-- ============================================================================
-- Migration 0002: Default session templates with clear placeholders for Juli
-- NOTE: Prices/URLs below use the confirmed 30 EUR initial tribute or explicit
-- placeholders to be updated by Juli in /admin before going live.
-- ============================================================================

INSERT OR IGNORE INTO session_types (
  id, slug, title, description,
  duration_minutes, buffer_minutes, min_notice_hours, default_capacity,
  throne_item_name, throne_item_url, expected_amount_minor, expected_currency,
  is_active, created_at, updated_at
) VALUES
  (
    'st_videocall_intro',
    'videollamada-1a1',
    'Videollamada 1 a 1',
    'Sesión individual en vivo. [COMPLETAR POR JULI: plataforma de videollamada y alcance exacto].',
    30, 15, 2, 1,
    '[COMPLETAR POR JULI: Nombre exacto del artículo en Throne]',
    'https://throne.com/goddessjuli',
    3000,
    'EUR',
    1,
    '2026-12-20T00:00:00.000Z',
    '2026-12-20T00:00:00.000Z'
  ),
  (
    'st_drain_session',
    'sesion-findom-chat',
    'Sesión de drenaje guiado',
    'Sesión enfocada en findom y tareas en tiempo real. [COMPLETAR POR JULI: duración y tarifa real en /admin].',
    20, 10, 2, 1,
    '[COMPLETAR POR JULI: Nombre exacto del artículo de drenaje en Throne]',
    'https://throne.com/goddessjuli',
    3000,
    'EUR',
    1,
    '2026-12-20T00:00:00.000Z',
    '2026-12-20T00:00:00.000Z'
  );

-- Default weekly template (Mon–Fri 18:00–21:00 ART, Sat 16:00–19:00 ART — editable in /admin)
INSERT OR IGNORE INTO weekly_templates (
  id, session_type_id, day_of_week, start_time_ar, end_time_ar, capacity_override, is_active, created_at
) VALUES
  ('wt_vc_mon', 'st_videocall_intro', 1, '18:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_vc_tue', 'st_videocall_intro', 2, '18:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_vc_wed', 'st_videocall_intro', 3, '18:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_vc_thu', 'st_videocall_intro', 4, '18:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_vc_fri', 'st_videocall_intro', 5, '18:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_vc_sat', 'st_videocall_intro', 6, '16:00', '19:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_dr_tue', 'st_drain_session', 2, '21:00', '23:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_dr_thu', 'st_drain_session', 4, '21:00', '23:00', NULL, 1, '2026-12-20T00:00:00.000Z'),
  ('wt_dr_sat', 'st_drain_session', 6, '19:00', '21:00', NULL, 1, '2026-12-20T00:00:00.000Z');
