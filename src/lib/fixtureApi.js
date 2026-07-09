import { supabase } from './supabaseClient';

export const AUTHORIZED_ROLES = ['admin_fixture', 'operador'];
export const EDITABLE_JORNADA_STATES = ['plantilla', 'borrador', 'suspendido', 'confirmado'];
export const BADGE_STATES = [
  'plantilla',
  'borrador',
  'confirmado',
  'publicado',
  'suspendido',
  'reprogramado',
  'jugado',
  'observado',
];

export async function requireActiveOperator(user) {
  const { data, error } = await supabase
    .from('fixture_operadores')
    .select('user_id, estado, rol, created_at')
    .eq('estado', 'activo')
    .in('rol', AUTHORIZED_ROLES);

  if (error) throw error;

  const operator = (data || []).find((row) => row.user_id === user.id);
  if (!operator) {
    throw new Error('Tu usuario no esta habilitado como operador activo del fixture.');
  }

  return operator;
}

export async function fetchDashboardData() {
  const [competiciones, jornadasCount, partidosCount, pendientes, publicadas] = await Promise.all([
    supabase.from('fixture_competiciones').select('*').order('temporada', { ascending: false }),
    supabase.from('fixture_jornadas').select('*', { count: 'exact', head: true }),
    supabase.from('fixture_partidos').select('*', { count: 'exact', head: true }),
    supabase
      .from('fixture_jornadas')
      .select('*')
      .in('estado', ['plantilla', 'borrador', 'suspendido'])
      .order('numero_jornada', { ascending: true })
      .limit(8),
    supabase
      .from('fixture_jornadas')
      .select('*')
      .eq('estado', 'publicado')
      .order('fecha_sabado', { ascending: false })
      .limit(8),
  ]);

  throwFirstError([competiciones, jornadasCount, partidosCount, pendientes, publicadas]);

  return {
    competiciones: competiciones.data || [],
    jornadasCount: jornadasCount.count || 0,
    partidosCount: partidosCount.count || 0,
    pendientes: pendientes.data || [],
    publicadas: publicadas.data || [],
  };
}

export async function fetchCompeticiones() {
  const { data, error } = await supabase
    .from('fixture_competiciones')
    .select('*')
    .order('temporada', { ascending: false })
    .order('categoria', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function fetchFixtureEquipos(competicionId) {
  const { data, error } = await supabase
    .from('fixture_equipos')
    .select('id, competicion_id, equipo_id, numero_fixture, created_at')
    .eq('competicion_id', competicionId)
    .order('numero_fixture', { ascending: true });

  if (error) throw error;

  const equipos = await fetchEquiposByIds((data || []).map((row) => row.equipo_id));
  return (data || []).map((row) => ({
    ...row,
    equipo_nombre: equipos.get(row.equipo_id) || `Equipo ${row.equipo_id}`,
  }));
}

export async function fetchJornadas(competicionId, states = null) {
  let query = supabase
    .from('fixture_jornadas')
    .select('*')
    .eq('competicion_id', competicionId)
    .order('numero_jornada', { ascending: true });

  if (states?.length) query = query.in('estado', states);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function fetchPartidosByJornada(jornadaId) {
  const { data, error } = await supabase
    .from('fixture_partidos')
    .select(`
      id,
      jornada_id,
      orden_slot,
      dia_base,
      hora_base,
      cancha_base,
      fecha_programada,
      hora_programada,
      cancha_programada,
      estado,
      observacion,
      updated_at,
      equipo_local_numero,
      equipo_visitante_numero,
      equipo_local:equipos!fixture_partidos_equipo_local_id_fkey(id, nombre),
      equipo_visitante:equipos!fixture_partidos_equipo_visitante_id_fkey(id, nombre)
    `)
    .eq('jornada_id', jornadaId)
    .order('orden_slot', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function fetchPartidosWithTeams(jornadaId) {
  const partidos = await fetchPartidosByJornada(jornadaId);
  return partidos.map((partido) => ({
    ...partido,
    local_nombre: formatJoinedTeam(partido.equipo_local_numero, partido.equipo_local),
    visitante_nombre: formatJoinedTeam(partido.equipo_visitante_numero, partido.equipo_visitante),
  }));
}

export async function confirmJornada({ jornadaId, fechaSabado, fechaDomingo, publicar }) {
  const { error } = await supabase.rpc('confirmar_jornada_fixture', {
    p_jornada_id: Number(jornadaId),
    p_fecha_sabado: fechaSabado,
    p_fecha_domingo: fechaDomingo,
    p_publicar: publicar,
  });

  if (error) throw error;
}

export async function updatePartido(partidoId, values, previousPartido, userId) {
  const updatePayload = {
    fecha_programada: values.fecha_programada || null,
    hora_programada: values.hora_programada || null,
    cancha_programada: values.cancha_programada || null,
    estado: values.estado,
    observacion: values.observacion || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('fixture_partidos')
    .update(updatePayload)
    .eq('id', partidoId)
    .select('*')
    .single();

  if (error) throw error;

  const action = buildCambioLogAction(previousPartido, data);
  const { error: logError } = await supabase.from('fixture_cambios_log').insert({
    usuario_id: userId,
    accion: action,
  });

  if (logError) {
    return {
      partido: data,
      logWarning: `El partido se guardo, pero no se pudo registrar el log: ${logError.message}`,
    };
  }

  return { partido: data, logWarning: null };
}


async function fetchEquiposByIds(ids) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return new Map();

  const { data, error } = await supabase.from('equipos').select('id, nombre').in('id', uniqueIds);
  if (error) throw error;
  return new Map((data || []).map((row) => [row.id, row.nombre]));
}

function formatJoinedTeam(numero, equipo) {
  const prefix = numero ? `${numero}. ` : '';
  if (equipo?.nombre) return `${prefix}${equipo.nombre}`;
  if (equipo?.id) return `${prefix}Equipo ${equipo.id}`;
  return `${prefix}Sin equipo`;
}
function buildCambioLogAction(before, after) {
  const fields = ['fecha_programada', 'hora_programada', 'cancha_programada', 'estado', 'observacion'];
  const changes = fields
    .filter((field) => normalizeValue(before?.[field]) !== normalizeValue(after?.[field]))
    .map((field) => `${field}: "${normalizeValue(before?.[field])}" -> "${normalizeValue(after?.[field])}"`);

  return `fixture_partidos id=${after.id}; ${changes.length ? changes.join('; ') : 'sin cambios visibles'}`;
}

function normalizeValue(value) {
  if (value === null || value === undefined || value === '') return '-';
  return String(value);
}

function throwFirstError(results) {
  const failed = results.find((result) => result.error);
  if (failed) throw failed.error;
}
