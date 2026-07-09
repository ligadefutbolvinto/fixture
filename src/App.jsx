import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  Lock,
  Medal,
  ShieldCheck,
  Trophy,
  UsersRound,
} from 'lucide-react';
import { supabase } from './lib/supabaseClient';
import {
  BADGE_STATES,
  EDITABLE_JORNADA_STATES,
  confirmJornada,
  fetchCompeticiones,
  fetchDashboardData,
  fetchFixtureEquipos,
  fetchJornadas,
  fetchPartidosWithTeams,
  requireActiveOperator,
  updatePartido,
} from './lib/fixtureApi';
import {
  Alert,
  Button,
  DataTable,
  EmptyState,
  Field,
  IconButton,
  PageHeader,
  RefreshButton,
  StateBadge,
  icons,
} from './components/ui.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'equipos', label: 'Equipos', icon: UsersRound },
  { id: 'fixture', label: 'Fixture base', icon: ClipboardList },
  { id: 'confirmar', label: 'Confirmar jornada', icon: CalendarDays },
  { id: 'reprogramar', label: 'Reprogramaciones', icon: ListChecks },
  { id: 'resultados', label: 'Resultados', icon: Medal },
];

export default function App() {
  const [session, setSession] = useState(null);
  const [operator, setOperator] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading');
  const [authError, setAuthError] = useState('');
  const [activeView, setActiveView] = useState('dashboard');

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthStatus(data.session ? 'checking' : 'anonymous');
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setOperator(null);
      setAuthError('');
      setAuthStatus(nextSession ? 'checking' : 'anonymous');
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) return;

    let mounted = true;
    setAuthStatus('checking');
    requireActiveOperator(session.user)
      .then((row) => {
        if (!mounted) return;
        setOperator(row);
        setAuthStatus('ready');
      })
      .catch((error) => {
        if (!mounted) return;
        setAuthError(error.message);
        setAuthStatus('blocked');
      });

    return () => {
      mounted = false;
    };
  }, [session]);

  async function handleLogout() {
    await supabase.auth.signOut();
    setActiveView('dashboard');
  }

  if (authStatus === 'loading') return <BootScreen text="Preparando panel de fixture..." />;
  if (!session) return <LoginView />;

  if (authStatus === 'checking') {
    return <BootScreen text="Verificando operador activo..." />;
  }

  if (authStatus === 'blocked') {
    return (
      <AccessDenied
        error={authError}
        email={session.user.email}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <Shell
      activeView={activeView}
      onNavigate={setActiveView}
      email={session.user.email}
      operator={operator}
      onLogout={handleLogout}
    >
      {activeView === 'dashboard' && <DashboardView />}
      {activeView === 'equipos' && <EquiposView />}
      {activeView === 'fixture' && <FixtureBaseView />}
      {activeView === 'confirmar' && <ConfirmarJornadaView />}
      {activeView === 'reprogramar' && <ReprogramacionesView userId={session.user.id} />}
      {activeView === 'resultados' && <ResultadosView />}
    </Shell>
  );
}

function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Ingresa correo y contraseña.');
      return;
    }

    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);

    if (signInError) setError(signInError.message);
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="brand-mark">
          <Trophy size={34} />
        </div>
        <h1>Fixture Liga de Futbol de Vinto</h1>
        <p>Panel administrativo exclusivo para confirmar jornadas deportivas y publicar programaciones.</p>

        <form onSubmit={handleSubmit} className="login-form">
          <Field label="Correo">
            <input
              type="email"
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="operador@liga.com"
            />
          </Field>
          <Field label="Contraseña">
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
            />
          </Field>
          <Alert>{error}</Alert>
          <Button busy={busy} icon={ShieldCheck} type="submit">
            Ingresar
          </Button>
        </form>
      </section>
    </main>
  );
}

function Shell({ activeView, onNavigate, email, operator, onLogout, children }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark small">
            <Trophy size={22} />
          </div>
          <div>
            <strong>Fixture Vinto</strong>
            <span>{operator?.rol || 'operador'}</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navegacion principal">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={activeView === item.id ? 'active' : ''}
              onClick={() => onNavigate(item.id)}
              type="button"
            >
              <item.icon size={18} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <span>Operador autenticado</span>
            <strong>{email}</strong>
          </div>
          <IconButton label="Cerrar sesion" icon={icons.LogOut} onClick={onLogout} />
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

function DashboardView() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  async function load() {
    setBusy(true);
    setError('');
    try {
      setData(await fetchDashboardData());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const activeCompetitions = (data?.competiciones || []).filter((item) => item.estado === 'activo');

  return (
    <section className="view-stack">
      <PageHeader
        title="Dashboard"
        description="Resumen operativo del fixture por jornada deportiva y estado de publicacion."
        action={<RefreshButton busy={busy} onClick={load} />}
      />
      <Alert>{error}</Alert>

      <div className="metric-grid">
        <MetricCard label="Categorias activas" value={activeCompetitions.length} />
        <MetricCard label="Jornadas cargadas" value={data?.jornadasCount ?? '-'} />
        <MetricCard label="Partidos cargados" value={data?.partidosCount ?? '-'} />
      </div>

      <div className="split-grid">
        <Panel title="Proximas jornadas por confirmar">
          <JornadasList jornadas={data?.pendientes || []} />
        </Panel>
        <Panel title="Jornadas publicadas">
          <JornadasList jornadas={data?.publicadas || []} />
        </Panel>
      </div>

      <Panel title="Categorias activas de competicion">
        <DataTable
          rows={activeCompetitions}
          columns={[
            { key: 'temporada', label: 'Temporada' },
            { key: 'categoria', label: 'Categoria' },
            { key: 'nombre', label: 'Competicion' },
            { key: 'estado', label: 'Estado', render: (row) => <StateBadge state={row.estado} /> },
          ]}
        />
      </Panel>
    </section>
  );
}

function EquiposView() {
  const [competiciones, setCompeticiones] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [equipos, setEquipos] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadCompeticiones() {
      setBusy(true);
      setError('');
      try {
        const next = await fetchCompeticiones();
        setCompeticiones(next);
        setSelectedId(String(next[0]?.id || ''));
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setBusy(false);
      }
    }
    loadCompeticiones();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setEquipos([]);
      return;
    }

    async function loadEquipos() {
      setBusy(true);
      setError('');
      try {
        setEquipos(await fetchFixtureEquipos(selectedId));
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setBusy(false);
      }
    }
    loadEquipos();
  }, [selectedId]);

  const validation = useMemo(() => validateFixtureNumbers(equipos), [equipos]);

  return (
    <section className="view-stack">
      <PageHeader
        title="Equipos por categoria"
        description="Numeracion del fixture por temporada y categoria."
        action={<RefreshButton busy={busy} onClick={() => selectedId && fetchFixtureEquipos(selectedId).then(setEquipos).catch((e) => setError(e.message))} />}
      />
      <Alert>{error}</Alert>

      <Panel>
        <div className="filters-row">
          <CompetitionSelect
            value={selectedId}
            onChange={setSelectedId}
            competiciones={competiciones}
            label="Temporada y categoria"
          />
        </div>
      </Panel>

      <div className="status-strip">
        <ValidationPill ok={!validation.missing.length} text={validation.missing.length ? `Faltan numeros: ${validation.missing.join(', ')}` : 'Sin numeros faltantes'} />
        <ValidationPill ok={!validation.duplicates.length} text={validation.duplicates.length ? `Duplicados: ${validation.duplicates.join(', ')}` : 'Sin duplicados'} />
      </div>

      <Panel title="Equipos asociados">
        <DataTable
          rows={equipos}
          columns={[
            { key: 'numero_fixture', label: 'Numero fixture' },
            { key: 'equipo_nombre', label: 'Equipo' },
            { key: 'equipo_id', label: 'ID equipo' },
          ]}
        />
      </Panel>
    </section>
  );
}

function FixtureBaseView() {
  const fixture = useFixtureSelection();

  return (
    <section className="view-stack">
      <PageHeader
        title="Fixture base"
        description="Vista completa de la primera ronda por jornada deportiva. La fecha calendario se asigna al confirmar."
        action={<RefreshButton busy={fixture.busy} onClick={fixture.reload} />}
      />
      <Alert>{fixture.error}</Alert>

      <Panel>
        <SelectionGrid fixture={fixture} jornadaStates={null} />
      </Panel>

      <div className="split-grid wide-left">
        <Panel title="Jornadas">
          <JornadaButtons fixture={fixture} />
        </Panel>
        <Panel title={fixture.selectedJornada ? jornadaTitle(fixture.selectedJornada) : 'Partidos'}>
          <PartidosTable partidos={fixture.partidos} />
        </Panel>
      </div>
    </section>
  );
}

function ConfirmarJornadaView() {
  const fixture = useFixtureSelection(EDITABLE_JORNADA_STATES);
  const [fechaSabado, setFechaSabado] = useState('');
  const [fechaDomingo, setFechaDomingo] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  useEffect(() => {
    setFechaSabado(fixture.selectedJornada?.fecha_sabado || '');
    setFechaDomingo(fixture.selectedJornada?.fecha_domingo || '');
    setMessage('');
    setError('');
  }, [fixture.selectedJornada?.id]);

  const previewRows = fixture.partidos.map((partido) => ({
    ...partido,
    dia_real: partido.dia_base === 'SAB' ? fechaSabado : fechaDomingo,
    hora_real: partido.hora_programada || partido.hora_base,
    cancha_real: partido.cancha_programada || partido.cancha_base,
  }));

  async function handleConfirm(publicar) {
    setMessage('');
    setError('');

    if (!fixture.selectedJornada?.id || !fechaSabado || !fechaDomingo) {
      setError('Selecciona una jornada e ingresa fecha real para sabado y domingo.');
      return;
    }

    setBusyAction(publicar ? 'publicar' : 'confirmar');
    try {
      await confirmJornada({
        jornadaId: fixture.selectedJornada.id,
        fechaSabado,
        fechaDomingo,
        publicar,
      });
      setMessage(publicar ? 'Jornada confirmada y publicada.' : 'Jornada confirmada sin publicar.');
      await fixture.reload();
    } catch (confirmError) {
      setError(confirmError.message);
    } finally {
      setBusyAction('');
    }
  }

  return (
    <section className="view-stack">
      <PageHeader
        title="Confirmar jornada"
        description="Asigna sabado y domingo reales a la jornada deportiva seleccionada."
        action={<RefreshButton busy={fixture.busy} onClick={fixture.reload} />}
      />
      <Alert>{fixture.error || error}</Alert>
      <Alert type="success">{message}</Alert>

      <Panel>
        <SelectionGrid fixture={fixture} jornadaStates={EDITABLE_JORNADA_STATES} />
        <div className="filters-row date-row">
          <Field label="Fecha sabado real">
            <input type="date" value={fechaSabado} onChange={(event) => setFechaSabado(event.target.value)} />
          </Field>
          <Field label="Fecha domingo real">
            <input type="date" value={fechaDomingo} onChange={(event) => setFechaDomingo(event.target.value)} />
          </Field>
        </div>
      </Panel>

      <Panel
        title="Vista previa generada"
        action={
          <div className="actions-row">
            <Button
              icon={icons.CheckCircle2}
              variant="secondary"
              busy={busyAction === 'confirmar'}
              onClick={() => handleConfirm(false)}
            >
              Confirmar sin publicar
            </Button>
            <Button
              icon={icons.CalendarCheck}
              busy={busyAction === 'publicar'}
              onClick={() => handleConfirm(true)}
            >
              Confirmar y publicar
            </Button>
          </div>
        }
      >
        <DataTable
          rows={previewRows}
          emptyText="Selecciona una jornada para generar la vista previa."
          columns={[
            { key: 'orden_slot', label: 'Slot' },
            { key: 'dia_real', label: 'Dia real' },
            { key: 'hora_real', label: 'Hora' },
            { key: 'cancha_real', label: 'Cancha' },
            { key: 'local_nombre', label: 'Local' },
            { key: 'visitante_nombre', label: 'Visitante' },
          ]}
        />
      </Panel>
    </section>
  );
}

function ReprogramacionesView({ userId }) {
  const fixture = useFixtureSelection();
  const [selectedPartidoId, setSelectedPartidoId] = useState('');
  const selectedPartido = fixture.partidos.find((partido) => String(partido.id) === selectedPartidoId);
  const [form, setForm] = useState(emptyPartidoForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const next = selectedPartido || {};
    setForm({
      fecha_programada: next.fecha_programada || '',
      hora_programada: next.hora_programada || '',
      cancha_programada: next.cancha_programada || '',
      estado: next.estado || 'reprogramado',
      observacion: next.observacion || '',
    });
    setError('');
    setMessage('');
  }, [selectedPartidoId, selectedPartido?.updated_at]);

  useEffect(() => {
    setSelectedPartidoId(String(fixture.partidos[0]?.id || ''));
  }, [fixture.selectedJornada?.id, fixture.partidos.length]);

  async function handleSave() {
    setError('');
    setMessage('');

    if (!selectedPartido) {
      setError('Selecciona un partido para reprogramar.');
      return;
    }

    setBusy(true);
    try {
      const result = await updatePartido(selectedPartido.id, form, selectedPartido, userId);
      setMessage(result.logWarning || 'Cambios guardados y registrados en el log.');
      await fixture.reloadPartidos();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="view-stack">
      <PageHeader
        title="Reprogramaciones"
        description="Modifica fecha, hora, cancha, estado u observacion de un partido especifico."
        action={<RefreshButton busy={fixture.busy} onClick={fixture.reload} />}
      />
      <Alert>{fixture.error || error}</Alert>
      <Alert type={message.startsWith('El partido se guardo') ? 'warning' : 'success'}>{message}</Alert>

      <Panel>
        <SelectionGrid fixture={fixture} jornadaStates={null} />
        <div className="filters-row">
          <Field label="Partido">
            <select value={selectedPartidoId} onChange={(event) => setSelectedPartidoId(event.target.value)}>
              {fixture.partidos.map((partido) => (
                <option key={partido.id} value={partido.id}>
                  Slot {partido.orden_slot} - {partido.local_nombre} vs {partido.visitante_nombre}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Panel>

      {selectedPartido ? (
        <Panel
          title="Editar partido"
          action={
            <Button icon={icons.Save} busy={busy} onClick={handleSave}>
              Guardar cambios
            </Button>
          }
        >
          <div className="form-grid">
            <Field label="Fecha programada">
              <input
                type="date"
                value={form.fecha_programada}
                onChange={(event) => setForm({ ...form, fecha_programada: event.target.value })}
              />
            </Field>
            <Field label="Hora programada">
              <input
                type="time"
                value={form.hora_programada}
                onChange={(event) => setForm({ ...form, hora_programada: event.target.value })}
              />
            </Field>
            <Field label="Cancha programada">
              <input
                value={form.cancha_programada}
                onChange={(event) => setForm({ ...form, cancha_programada: event.target.value })}
              />
            </Field>
            <Field label="Estado">
              <select value={form.estado} onChange={(event) => setForm({ ...form, estado: event.target.value })}>
                {BADGE_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </Field>
            <label className="field wide">
              <span>Observacion</span>
              <textarea
                value={form.observacion}
                rows={4}
                onChange={(event) => setForm({ ...form, observacion: event.target.value })}
              />
            </label>
          </div>
        </Panel>
      ) : (
        <EmptyState title="Sin partido seleccionado" text="Selecciona una jornada con partidos cargados." />
      )}
    </section>
  );
}

function ResultadosView() {
  return (
    <section className="view-stack">
      <PageHeader
        title="Resultados"
        description="Estructura inicial preparada para fixture_resultados y fixture_eventos."
      />

      <div className="locked-panel">
        <Lock size={30} />
        <div>
          <h2>Proxima fase</h2>
          <p>
            La captura de resultados queda preparada para goles local, goles visitante, observaciones y eventos, sin
            activar tabla de posiciones todavia.
          </p>
        </div>
      </div>

      <Panel title="Componentes previstos">
        <DataTable
          rows={[
            { campo: 'fixture_resultados.partido_id', uso: 'Relacionar resultado con partido confirmado o jugado' },
            { campo: 'fixture_resultados.goles_local', uso: 'Registrar marcador local' },
            { campo: 'fixture_resultados.goles_visitante', uso: 'Registrar marcador visitante' },
            { campo: 'fixture_eventos', uso: 'Preparar eventos por jugador y equipo' },
          ]}
          columns={[
            { key: 'campo', label: 'Campo' },
            { key: 'uso', label: 'Uso futuro' },
          ]}
        />
      </Panel>
    </section>
  );
}

function useFixtureSelection(jornadaStates = null) {
  const [competiciones, setCompeticiones] = useState([]);
  const [selectedCompetitionId, setSelectedCompetitionId] = useState('');
  const [jornadas, setJornadas] = useState([]);
  const [selectedJornadaId, setSelectedJornadaId] = useState('');
  const [partidos, setPartidos] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const selectedJornada = jornadas.find((jornada) => String(jornada.id) === selectedJornadaId);

  async function loadCompeticiones() {
    setBusy(true);
    setError('');
    try {
      const next = await fetchCompeticiones();
      setCompeticiones(next);
      setSelectedCompetitionId((current) => current || String(next[0]?.id || ''));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadJornadas(competitionId = selectedCompetitionId) {
    if (!competitionId) {
      setJornadas([]);
      setSelectedJornadaId('');
      return;
    }
    setBusy(true);
    setError('');
    setPartidos([]);
    try {
      const next = await fetchJornadas(competitionId, jornadaStates);
      setJornadas(next);
      setSelectedJornadaId((current) => {
        if (next.some((jornada) => String(jornada.id) === current)) return current;
        return String(next[0]?.id || '');
      });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadPartidos(jornadaId = selectedJornadaId) {
    if (!jornadaId) {
      setPartidos([]);
      return;
    }
    setBusy(true);
    setError('');
    try {
      setPartidos(await fetchPartidosWithTeams(jornadaId));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadCompeticiones();
  }, []);

  useEffect(() => {
    loadJornadas(selectedCompetitionId);
  }, [selectedCompetitionId]);

  useEffect(() => {
    loadPartidos(selectedJornadaId);
  }, [selectedJornadaId]);

  return {
    competiciones,
    selectedCompetitionId,
    setSelectedCompetitionId,
    jornadas,
    selectedJornadaId,
    setSelectedJornadaId,
    selectedJornada,
    partidos,
    busy,
    error,
    reload: async () => {
      await loadJornadas(selectedCompetitionId);
      await loadPartidos(selectedJornadaId);
    },
    reloadPartidos: () => loadPartidos(selectedJornadaId),
  };
}

function SelectionGrid({ fixture, jornadaStates }) {
  return (
    <div className="filters-row">
      <CompetitionSelect
        value={fixture.selectedCompetitionId}
        onChange={fixture.setSelectedCompetitionId}
        competiciones={fixture.competiciones}
        label="Competicion"
      />
      <Field label={jornadaStates ? `Jornada (${jornadaStates.join(', ')})` : 'Jornada deportiva'}>
        <select value={fixture.selectedJornadaId} onChange={(event) => fixture.setSelectedJornadaId(event.target.value)}>
          {fixture.jornadas.map((jornada) => (
            <option key={jornada.id} value={jornada.id}>
              {jornadaTitle(jornada)} - {jornada.estado}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

function CompetitionSelect({ value, onChange, competiciones, label }) {
  return (
    <Field label={label}>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {competiciones.map((competicion) => (
          <option key={competicion.id} value={competicion.id}>
            {competitionLabel(competicion)}
          </option>
        ))}
      </select>
    </Field>
  );
}

function JornadaButtons({ fixture }) {
  if (!fixture.jornadas.length) {
    return <EmptyState title="Sin jornadas" text="No hay jornadas cargadas para esta competicion." />;
  }

  return (
    <div className="jornada-list">
      {fixture.jornadas.map((jornada) => (
        <button
          key={jornada.id}
          type="button"
          className={fixture.selectedJornadaId === String(jornada.id) ? 'selected' : ''}
          onClick={() => fixture.setSelectedJornadaId(String(jornada.id))}
        >
          <span>{jornadaTitle(jornada)}</span>
          <StateBadge state={jornada.estado} />
        </button>
      ))}
    </div>
  );
}

function PartidosTable({ partidos }) {
  return (
    <DataTable
      rows={partidos}
      emptyText="No hay partidos cargados para esta jornada."
      columns={[
        { key: 'orden_slot', label: 'Slot' },
        { key: 'dia_base', label: 'Dia base' },
        { key: 'hora_base', label: 'Hora base' },
        { key: 'cancha_base', label: 'Cancha base' },
        { key: 'local_nombre', label: 'Local' },
        { key: 'visitante_nombre', label: 'Visitante' },
        { key: 'estado', label: 'Estado', render: (row) => <StateBadge state={row.estado} /> },
      ]}
    />
  );
}

function JornadasList({ jornadas }) {
  if (!jornadas.length) return <EmptyState title="Sin registros" text="No hay jornadas en este estado." />;

  return (
    <div className="compact-list">
      {jornadas.map((jornada) => (
        <div key={jornada.id} className="compact-row">
          <div>
            <strong>{jornadaTitle(jornada)}</strong>
            <span>
              Sab {formatDate(jornada.fecha_sabado)} · Dom {formatDate(jornada.fecha_domingo)}
            </span>
          </div>
          <StateBadge state={jornada.estado} />
        </div>
      ))}
    </div>
  );
}

function Panel({ title, action, children }) {
  return (
    <section className="panel">
      {(title || action) && (
        <div className="panel-header">
          {title ? <h2>{title}</h2> : <span />}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function MetricCard({ label, value }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ValidationPill({ ok, text }) {
  return <span className={`validation-pill ${ok ? 'ok' : 'bad'}`}>{text}</span>;
}

function AccessDenied({ error, email, onLogout }) {
  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="brand-mark">
          <ShieldCheck size={34} />
        </div>
        <h1>Acceso no habilitado</h1>
        <p>{email}</p>
        <Alert>{error}</Alert>
        <Button icon={icons.LogOut} onClick={onLogout}>
          Cerrar sesion
        </Button>
      </section>
    </main>
  );
}

function BootScreen({ text }) {
  return (
    <main className="boot-screen">
      <div className="brand-mark">
        <Trophy size={34} />
      </div>
      <p>{text}</p>
    </main>
  );
}

function validateFixtureNumbers(rows) {
  const numbers = rows.map((row) => Number(row.numero_fixture)).filter((value) => Number.isFinite(value));
  const counts = new Map();
  numbers.forEach((number) => counts.set(number, (counts.get(number) || 0) + 1));

  const duplicates = [...counts.entries()].filter(([, count]) => count > 1).map(([number]) => number);
  const max = numbers.length ? Math.max(...numbers) : 0;
  const missing = [];

  for (let number = 1; number <= max; number += 1) {
    if (!counts.has(number)) missing.push(number);
  }

  return { duplicates, missing };
}

function emptyPartidoForm() {
  return {
    fecha_programada: '',
    hora_programada: '',
    cancha_programada: '',
    estado: 'reprogramado',
    observacion: '',
  };
}

function competitionLabel(competicion) {
  return `${competicion.temporada} · ${competicion.categoria} · ${competicion.nombre}`;
}

function jornadaTitle(jornada) {
  return jornada?.nombre || `Fecha ${jornada?.numero_jornada || '-'}`;
}

function formatDate(value) {
  if (!value) return 'pendiente';
  return value;
}
