export type UserRole = 'ADMIN' | 'MEMBER';
export type BisiFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type BisiGroupStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'CANCELLED';
export type SlotStatus = 'ACTIVE' | 'TRANSFERRED' | 'INACTIVE';
export type CycleStatus = 'UPCOMING' | 'OPEN' | 'PARTIAL' | 'COMPLETED' | 'OVERDUE';
export type PaymentMode = 'UPI' | 'CASH' | 'BANK_TRANSFER';
export type PaymentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';
export type DrawType = 'IN_APP_RANDOM' | 'MANUAL_OFFLINE';
export type PayoutStatus = 'PENDING' | 'PARTIAL' | 'SETTLED';
export type NotificationChannel = 'IN_APP' | 'WHATSAPP' | 'WEB_PUSH';
export type TemplateLanguage = 'EN' | 'HI' | 'MR';

export interface User {
  id: string;
  full_name: string;
  phone: string;
  email?: string | null;
  role: UserRole;
  preferred_language?: TemplateLanguage;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  user: User;
}

export interface BisiGroup {
  id: string;
  name: string;
  description?: string | null;
  installment_amount: number;
  frequency: BisiFrequency;
  total_slots: number;
  start_date: string;
  grace_period_days: number;
  late_fee_amount: number;
  commission_percent: number;
  whatsapp_group_link?: string | null;
  status: BisiGroupStatus;
  created_by?: string;
  active_cycle_number?: number;
  total_collected?: number;
  total_due?: number;
  eligible_draw_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface BisiSlot {
  id: string;
  group_id: string;
  group_name?: string;
  slot_number: number;
  member_id: string;
  member_name?: string;
  member_phone?: string;
  display_name: string;
  has_won: boolean;
  won_cycle_number?: number | null;
  status: SlotStatus;
  created_at?: string;
  updated_at?: string;
}

export interface SlotTransfer {
  id: string;
  slot_id: string;
  from_member_id: string;
  from_member_name?: string;
  to_member_id: string;
  to_member_name?: string;
  transfer_date: string;
  reason?: string | null;
  transferred_by?: string;
  created_at?: string;
}

export interface Cycle {
  id: string;
  group_id: string;
  group_name?: string;
  cycle_number: number;
  due_date: string;
  total_due: number;
  total_collected: number;
  status: CycleStatus;
  paid_count?: number;
  pending_count?: number;
  late_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Payment {
  id: string;
  cycle_id: string;
  group_id?: string;
  group_name?: string;
  cycle_number?: number;
  slot_id: string;
  slot_number?: number;
  member_id: string;
  member_name?: string;
  member_phone?: string;
  amount_due: number;
  amount_paid: number;
  late_fee: number;
  payment_mode: PaymentMode;
  utr_reference?: string | null;
  receipt_url?: string | null;
  status: PaymentStatus;
  paid_at?: string | null;
  recorded_by?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface LuckyDraw {
  id: string;
  group_id: string;
  group_name?: string;
  cycle_id: string;
  cycle_number?: number;
  winning_slot_id: string;
  winning_slot_number?: number;
  winner_member_name?: string;
  draw_type: DrawType;
  random_seed?: string | null;
  eligible_slot_ids: string[];
  photo_url?: string | null;
  notes?: string | null;
  drawn_by?: string | null;
  drawn_at: string;
  created_at?: string;
}

export interface Payout {
  id: string;
  group_id: string;
  group_name?: string;
  cycle_id: string;
  cycle_number?: number;
  winning_slot_id: string;
  winning_slot_number?: number;
  winner_member_id: string;
  winner_member_name?: string;
  winner_phone?: string;
  total_pot: number;
  commission_amount: number;
  net_payout: number;
  cash_amount: number;
  upi_amount: number;
  bank_amount: number;
  utr_reference?: string | null;
  status: PayoutStatus;
  disbursed_at?: string | null;
  recorded_by?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Notification {
  id: string;
  user_id?: string | null;
  group_id?: string | null;
  group_name?: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  event_type: string;
  is_read: boolean;
  whatsapp_status?: string | null;
  created_at: string;
}

export interface NotificationTemplate {
  id: string;
  event_type: string;
  language: TemplateLanguage;
  template_body: string;
  is_active: boolean;
  updated_at?: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  performed_by?: string | null;
  performed_by_name?: string;
  created_at: string;
}

export interface DashboardSummary {
  total_active_groups: number;
  total_members: number;
  total_collected_this_month: number;
  total_pending_this_month: number;
  total_overdue_amount: number;
  overdue_count: number;
  upcoming_draws_count: number;
  total_payouts_settled: number;
  recent_payments?: Payment[];
  upcoming_cycles?: Cycle[];
  active_groups?: BisiGroup[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  durationMs?: number;
}
