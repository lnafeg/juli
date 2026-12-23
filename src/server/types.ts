export type BookingStatus =
  | "held"
  | "confirmed"
  | "expired"
  | "cancelled"
  | "completed"
  | "no_show"
  | "manual_review";

export type SlotAvailabilityStatus = "libre" | "quedan_x" | "completo" | "cerrado";

export interface DbPreparedStatement {
  bind(...values: unknown[]): DbPreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { changes: number } }>;
}

export interface DbLike {
  prepare(query: string): DbPreparedStatement;
  batch<T = unknown>(
    statements: DbPreparedStatement[]
  ): Promise<Array<{ success: boolean; results?: T[]; meta?: { changes: number } }>>;
}

export interface AppEnv {
  DB: DbLike;
  SITE_URL?: string;
  BOOKING_HOLD_MINUTES?: string;
  THRONE_WEBHOOK_MAX_SKEW_SECONDS?: string;
  THRONE_PUBLIC_KEY_HEX?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_BYPASS_TOKEN?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_ALLOWED_EMAILS?: string;
  OWNER_ADMIN_EMAIL?: string;
  OWNER_BOOTSTRAP_SECRET?: string;
  OWNER_NOTIFY_EMAIL?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  ALLOW_DEV_ADMIN_BYPASS?: string;
  DEV_LOCAL_ADMIN_EMAIL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_ADMIN_CHAT_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  EXCHANGE_RATE_API_URL?: string;
}

export interface HostSettingsRecord {
  id: number;
  host_timezone: string;
  host_location_label: string;
  travel_notice: string;
  weekly_templates_enabled?: number;
  updated_at: string;
}

export interface SessionTypeRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  default_capacity: number;
  require_throne_tribute?: number;
  throne_item_name: string;
  throne_item_url: string;
  expected_amount_minor: number;
  expected_currency: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface WeeklyTemplateRecord {
  id: string;
  session_type_id: string;
  day_of_week: number;
  start_time_ar: string;
  end_time_ar: string;
  capacity_override: number | null;
  is_active: number;
  created_at: string;
}

export interface DateExceptionRecord {
  id: string;
  session_type_id: string | null;
  date_ar: string;
  is_closed: number;
  start_time_ar: string | null;
  end_time_ar: string | null;
  capacity_override: number | null;
  reason: string | null;
  host_timezone?: string | null;
  host_location_label?: string | null;
  created_at: string;
}

export interface BookingRecord {
  id: string;
  session_type_id: string;
  slot_start_utc: string;
  slot_end_utc: string;
  slot_date_ar: string;
  status: BookingStatus;
  code_hash: string | null;
  code_hint: string | null;
  status_token_hash: string;
  hold_expires_at: string;
  expected_item_name: string;
  expected_throne_url: string;
  expected_amount_minor: number;
  expected_currency: string;
  visitor_timezone: string;
  throne_event_id: string | null;
  throne_gifter_username: string | null;
  matched_amount_minor: number | null;
  matched_currency: string | null;
  manual_review_reason: string | null;
  payment_source?: "throne_webhook" | "manual_admin";
  user_id: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicSlotDTO {
  sessionTypeId: string;
  dateAr: string;
  startTimeAr: string;
  endTimeAr: string;
  startUtc: string;
  endUtc: string;
  durationMinutes: number;
  capacity: number;
  remaining: number;
  status: SlotAvailabilityStatus;
  hostTimezone?: string;
  hostLocationLabel?: string | null;
}

export interface ThroneWebhookEnvelope {
  contract_version?: string;
  event_id?: string;
  event_type?: string;
  data?: {
    creator_id?: string;
    creator_username?: string;
    gifter_username?: string;
    message?: string | null;
    item_name?: string | null;
    item_title?: string | null;
    price?: number | string | null;
    amount?: number | string | null;
    currency?: string | null;
    is_surprise_gift?: boolean;
    [key: string]: unknown;
  };
}

export interface UserProfileDTO {
  id: string;
  alias: string;
  email: string | null;
  telegramHandle: string | null;
  timezone: string;
  limitsNotes: string;
  passkeyCount: number;
  hasVerifiedPayment: boolean;
  initialPaid: boolean;
  initialPaidAt: string | null;
  createdAt: string;
}
