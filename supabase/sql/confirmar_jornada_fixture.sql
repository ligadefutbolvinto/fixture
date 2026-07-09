CREATE OR REPLACE FUNCTION confirmar_jornada_fixture(
  p_jornada_id BIGINT,
  p_fecha_sabado DATE,
  p_fecha_domingo DATE,
  p_publicar BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NOT public.es_operador_fixture() THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE fixture_jornadas
  SET
    fecha_sabado = p_fecha_sabado,
    fecha_domingo = p_fecha_domingo,
    estado = CASE WHEN p_publicar THEN 'publicado' ELSE 'confirmado' END,
    confirmado_por = auth.uid(),
    confirmado_en = NOW(),
    publicado_por = CASE WHEN p_publicar THEN auth.uid() ELSE publicado_por END,
    publicado_en = CASE WHEN p_publicar THEN NOW() ELSE publicado_en END,
    updated_at = NOW()
  WHERE id = p_jornada_id;

  UPDATE fixture_partidos
  SET
    fecha_programada = CASE
      WHEN dia_base = 'SAB' THEN p_fecha_sabado
      WHEN dia_base = 'DOM' THEN p_fecha_domingo
    END,
    hora_programada = hora_base,
    cancha_programada = cancha_base,
    estado = CASE WHEN p_publicar THEN 'publicado' ELSE 'confirmado' END,
    updated_at = NOW()
  WHERE jornada_id = p_jornada_id;
END;
$$;
