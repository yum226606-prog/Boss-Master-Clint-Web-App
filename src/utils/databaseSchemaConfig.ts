/**
 * Exact verified existing database schema columns for Boss Aluminium & Glass.
 * STRICT WHITELIST: Only these exact column names exist in Supabase tables.
 * Any other or dropped column name is NEVER read, selected, or written.
 */

export const TABLE_COLUMNS_WHITELIST: Record<string, Set<string>> = {
  users: new Set([
    'device_id',
    'user_id',
    'name',
    'phone',
    'email',
    'cnic',
    'shop_address',
    'is_activated',
    'is_lifetime',
    'is_blocked',
    'block_reason',
    'cnic_front_url',
    'cnic_back_url',
    'selfie_url',
    'shop_photo_url',
    'subscription_tier',
    'activated_until',
    'last_payment_tid',
    'last_cloud_sync',
    'created_at',
    'status',
    'package_name',
    'password_hash',
    'latitude',
    'longitude',
    'location_url',
    'company_name',
    'ip_address',
    'mac_address',
    'device_model',
    'is_online',
    'last_seen',
    'force_logout_at',
    'fingerprint_enabled',
    'trial_used',
    'locked_tabs',
    'admin_notes',
    'updated_at',
    'reject_reason',
    'last_updated',
    'block_scope',
    'receipt_url',
    'trial_expires_at',
    'id',
    'active_session_token',
    'allow_multi_account',
    'role',
    'allow_second_cnic',
    'is_owner',
    'is_admin',
    'is_sub_admin',
    'last_login_at',
    'biometric_id',
    'google_id',
    'avatar_url',
    'auth_provider',
    'password',
    'otp_code',
    'otp_verified',
    'last_logout_at',
    'is_deleted',
    'is_self_deleted',
    'force_password_reset',
  ]),

  subscriptions: new Set([
    'device_id',
    'phone',
    'cnic',
    'is_activated',
    'is_lifetime',
    'activated_until',
    'subscription_tier',
    'last_payment_tid',
    'is_blocked',
    'last_updated',
    'updated_at',
    'user_name',
    'email',
    'package_name',
    'amount',
    'status',
    'payment_method',
    'receipt_url',
    'created_at',
    'bank_name',
    'reviewed_by',
    'reviewed_at',
    'approved_by',
    'approved_at',
    'rejected_by',
    'rejected_at',
    'admin_notes',
    'reject_reason',
    'last_cloud_sync',
    'force_logout_at',
    'trial_expires_at',
    'user_id',
    'active_session_token',
    'last_seen',
    'role',
    'is_owner',
    'is_admin',
    'is_sub_admin',
    'locked_tabs',
    'allow_multi_account',
    'allow_second_cnic',
    'mac_address',
    'fingerprint_enabled',
    'biometric_id',
    'gps_address',
    'gps_city',
    'id',
    'password',
    'otp_code',
    'trial_used',
    'latitude',
    'longitude',
    'location_url',
    'package_id',
    'cnic_front_url',
    'otp_verified',
    'is_self_deleted',
    'is_deleted',
    'force_password_reset',
    'selfie_url',
    'duration_days',
    'shop_photo_url',
    'cnic_back_url',
  ]),

  payment_requests: new Set([
    'id',
    'subscription_row_id',
    'device_id',
    'user_id',
    'user_name',
    'phone',
    'email',
    'cnic',
    'package_id',
    'package_name',
    'amount',
    'bank_account_id',
    'bank_name',
    'account_title',
    'account_number',
    'tid',
    'receipt_url',
    'status',
    'reject_reason',
    'approved_at',
    'created_at',
    'updated_at',
    'subscription_tier',
    'payment_method',
    'rejected_at',
    'duration_days',
  ]),

  otp_codes: new Set([
    'id',
    'email',
    'phone',
    'device_id',
    'otp_code',
    'purpose',
    'status',
    'expires_at',
    'created_at',
  ]),

  messages: new Set([
    'id',
    'device_id',
    'user_name',
    'phone',
    'message',
    'is_read',
    'is_resolved',
    'created_at',
    'user_id',
    'email',
    'subject',
    'status',
    'admin_reply',
    'replied_at',
    'resolved_by',
    'resolved_at',
    'user_phone',
    'user_email',
    'cnic',
    'request_type',
    'updated_at',
    'is_from_admin',
    'is_broadcast',
    'deleted_by_client',
    'attachment_url',
  ]),

  app_configs: new Set([
    'id',
    'key',
    'config_key',
    'value',
    'updated_at',
    'updated_by',
    'created_at',
    'config_json',
    'main_logo_url',
    'letterhead_bg_url',
  ]),

  broadcasts: new Set([
    'id',
    'title',
    'message',
    'banner_image_url',
    'is_visible',
    'created_at',
  ]),

  offers: new Set([
    'id',
    'title',
    'discount_percentage',
    'description',
    'is_active',
    'valid_until',
    'created_at',
  ]),

  rate_lists: new Set(['id', 'title', 'data', 'created_at']),
};

/**
 * Filter an object or array of objects strictly to allowed database columns for the target table.
 */
export function sanitizePayloadForTable(table: string, payload: any): any {
  if (!payload || typeof payload !== 'object') return payload;
  const allowed = TABLE_COLUMNS_WHITELIST[table];
  if (!allowed || allowed.size === 0) return payload;

  const sanitizeSingle = (item: Record<string, any>) => {
    const clean: Record<string, any> = {};
    for (const key of Object.keys(item)) {
      if (allowed.has(key)) {
        clean[key] = item[key];
      }
    }
    return clean;
  };

  if (Array.isArray(payload)) {
    return payload.map((item) =>
      item && typeof item === 'object' ? sanitizeSingle(item) : item
    );
  }

  return sanitizeSingle(payload);
}

/**
 * Filter query string parameters (specifically select=...) strictly to allowed database columns.
 */
export function sanitizeSelectQuery(table: string, queryStr?: string): string {
  if (!queryStr) return '';
  const allowed = TABLE_COLUMNS_WHITELIST[table];
  if (!allowed || allowed.size === 0) return queryStr;

  const parts = queryStr.split('&');
  const sanitizedParts = parts.map((part) => {
    if (part.startsWith('select=')) {
      const selectVal = part.slice('select='.length);
      if (selectVal === '*' || selectVal.includes('(')) {
        return part;
      }
      const requestedCols = selectVal.split(',');
      const validCols = requestedCols.filter((c) => allowed.has(c.trim()));
      return validCols.length > 0 ? `select=${validCols.join(',')}` : 'select=*';
    }
    return part;
  });

  return sanitizedParts.join('&');
}
