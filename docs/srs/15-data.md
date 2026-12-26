# Data

Every table and field from the schema document (Doc 02), followed by our changes. Almost every table also has `id`, `account_id` (which business owns the row), `created_at` and `updated_at`. Those four are not repeated below. Money fields end in `_idr` and hold whole rupiah. Fields that end in `_enc` are encrypted.

## Business, hotels and logins

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| accounts | A business and its settings, tax rates and payment keys | slug, name, custom_domain, reference_prefix, timezone, currency, plan_tier, monthly_ai_turn_cap, doku_environment, doku_client_id, doku_secret_key_enc, tax_percent, service_charge_percent, tax_mode, tax_compounds_on_service, rounding_step_idr, rounding_mode, settings, is_active | slug unique. custom_domain unique. plan_tier is one of starter_direct,growth_ai,pro_multi. doku_environment is one of sandbox,production. tax_mode is one of added,included. rounding_mode is one of nearest,up,down,none |
| properties | A hotel of a business | code, name, slug, property_type, street, desa, kecamatan, kabupaten, province, postal_code, country_code, latitude, longitude, whatsapp_e164, email, check_in_time, check_out_time, turnover_buffer_minutes, current_business_date, onboarding_completed_at, settings, is_active | property_type is one of villa,hotel,resort,wellness,dining. No two rows share account_id, code. No two rows share account_id, slug |
| users | Staff logins and roles | name, email, password_hash, role, property_scope, unit_scope, totp_secret_enc, totp_enabled_at, totp_last_counter, email_2fa_enabled_at, email_verified_at, pending_email, phone_e164, phone_verified_at, pending_phone_e164, preferred_locale, password_changed_at, last_login_at, is_active | role is one of owner,manager,reservations,housekeeping,accountant,marketing,developer. No two rows share account_id, email |
| user_sessions | Staff sign-in sessions | user_id, password_sig, two_factor_verified_at, active_property_id, ip_address, user_agent, expires_at, last_active_at |   |
| guest_users | Optional guest logins | full_name, email, password_hash, google_sub, whatsapp_e164, email_verified_at, whatsapp_verified_at, preferred_locale, password_changed_at | No two rows share account_id, email |
| guest_sessions | Guest sign-in sessions | guest_user_id, password_sig, ip_address, user_agent, expires_at, last_active_at |   |
| auth_verification_tokens | One-time codes and reset links | guard_scope, purpose, target_identifier, token_hash, attempts, resend_available_at, expires_at, consumed_at | guard_scope is one of staff,guest. purpose is one of password_reset,email_2fa,email_verify,phone_verify,magic_portal |

## Rooms, owners and photos

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| villa_owners | Outside owners of villas | name, email, whatsapp_e164, bank_name, bank_account_number, bank_account_holder, tax_id_npwp, default_management_fee_percent, notes, is_active |   |
| unit_types | Room types | property_id, code, name, slug, inventory_mode, short_description, description, before_you_book_notes, bedrooms, bathrooms, size_sqm, guests_included, max_guests, base_rate_idr, extra_guest_fee_idr, cleaning_fee_idr, default_min_nights, amenity_codes, card_icon_codes, translations, sort_order, is_active | inventory_mode is one of unique,pooled. No two rows share account_id, code. No two rows share account_id, property_id, slug |
| units | Single rooms or villas | property_id, unit_type_id, villa_owner_id, management_fee_percent, code, name, slug, room_number, floor, short_description, description, before_you_book_notes, wifi_ssid, wifi_password_enc, safe_instructions_enc, bedrooms, bathrooms, size_sqm, guests_included, max_guests, amenity_codes, card_icon_codes, exclude_from_stats, pets_allowed, pets_terms, housekeeping_status, housekeeping_notes, housekeeping_updated_at, housekeeping_updated_by, base_rate_idr, extra_guest_fee_idr, cleaning_fee_idr, default_min_nights, floor_rate_idr, ceiling_rate_idr, translations, bookable_online, sort_order, is_active | housekeeping_status is one of dirty,clean,inspected,out_of_order. No two rows share account_id, code. No two rows share account_id, slug. CHECK (max_guests >= guests_included). CHECK (ceiling_rate_idr IS NULL OR floor_rate_idr IS NULL OR ceiling_rate_idr >= floor_rate_idr) |
| unit_photos | Photos of rooms | unit_id, unit_type_id, r2_key_orig, r2_key_1600w, r2_key_800w, r2_key_400w, width_px, height_px, alt_text, caption, is_cover, sort_order |   |

## Prices, rules and vouchers

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| policies | Cancel, deposit and balance rules | code, name, preset, windows, refund_basis, deposit_percent, balance_due_days, description, translations, is_default, version | preset is one of flexible,moderate,strict,non_refundable,custom. refund_basis is one of percent_of_total,percent_of_paid. No two rows share account_id, code |
| house_rules | House rules and quiet hours | property_id, content_md, quiet_hours_start, quiet_hours_end, noise_penalty_idr, damage_deposit_idr, damage_deposit_method, translations, version | damage_deposit_method is one of none,cash_on_arrival,auth_link,online |
| rate_plans | Rate options | policy_id, code, name, description, derivation_type, derivation_value, min_nights, max_nights, advance_purchase_min_days, booking_from, booking_until, stay_from, stay_until, display_from, display_until, meals_included, translations, is_public, is_active, sort_order | derivation_type is one of none,percent,fixed_idr. meals_included is one of none,breakfast,half_board,full_board. No two rows share account_id, code |
| unit_rate_plans | Which rooms use which rate option | unit_id, rate_plan_id | PRIMARY KEY (unit_id, rate_plan_id) |
| seasons | Season date ranges | property_id, name, start_date, end_date, priority, color_hex | CHECK (end_date >= start_date) |
| season_rates | Season price for each room | season_id, unit_id, nightly_rate_idr, min_nights | No two rows share season_id, unit_id |
| date_overrides | Price and rules for one room on one date | unit_id, night_date, nightly_rate_idr, min_nights, closed_to_arrival, closed_to_departure, stop_sell, note | No two rows share unit_id, night_date |
| weekday_rules | Changes by day of week | unit_id, weekday, adjustment_type, adjustment_value, arrival_allowed | adjustment_type is one of none,percent,fixed_idr. No two rows share unit_id, weekday |
| addons | Extras sold with a booking | property_id, code, name, description, pricing_mode, price_idr, max_quantity, translations, is_public, is_active, sort_order | pricing_mode is one of per_stay,per_night,per_guest. No two rows share account_id, code |
| promo_codes | Vouchers | code, description, discount_type, discount_value, min_nights, valid_from, valid_until, stay_from, stay_until, max_uses, uses_count, applicable_unit_ids, is_active | discount_type is one of percent,fixed_idr. No two rows share account_id, code. CHECK (discount_type <> 'percent' OR discount_value <= 80). CHECK (max_uses IS NULL OR uses_count <= max_uses) |
| fx_rates | Exchange rates for display | base_currency, target_currency, rate, manual_override_rate, source, fetched_at | No two rows share account_id, base_currency, target_currency |

## Guests and bookings

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| guests | Guest profiles | guest_user_id, full_name, email, whatsapp_e164, country_code, preferred_locale, avatar_r2_key, marketing_opt_in, whatsapp_opt_out_at, status, special_dates, dietary_notes, preferences_json, notes, anonymized_at | status is one of none,vip,do_not_book |
| guest_photos | Photos of a guest visit | guest_id, r2_key_800w, r2_key_400w, caption, uploaded_by |   |
| guest_remarks | Staff notes about a guest | guest_id, reservation_id, category, stay_date, remark, created_by | category is one of general,preference,dietary,incident,vip_care,billing |
| group_blocks | Group bookings | property_id, code, name, organizer_name, organizer_email, organizer_whatsapp_e164, status, check_in, check_out, cutoff_date, agreed_discount_percent, billing_mode, notes, created_by | status is one of tentative,definite,cancelled. billing_mode is one of master,individual,split. No two rows share account_id, code. CHECK (check_out > check_in) |
| reservations | Bookings | property_id, guest_id, group_block_id, promo_code_id, reference, source, external_booking_id, status, payment_status, hold_kind, hold_expires_at, currency, display_currency, fx_rate_snapshot, subtotal_idr, discount_idr, addons_idr, service_charge_idr, tax_idr, total_idr, amount_due_now_idr, ota_commission_saved_idr, price_snapshot, policy_snapshot, pending_change, original_refund_deadline_at, arrival_time, special_requests, stay_portal_token_hash, pre_arrival_sent_at, confirmed_at, checked_in_at, checked_out_at, cancelled_at, cancel_reason, created_by | source is one of website,whatsapp,airbnb,vrbo,booking_com,channex_ota,instagram,email,phone,walk_in,agent,repeat_guest,ai_concierge,other. status is one of quote,hold,confirmed,checked_in,checked_out,expired,paid_needs_rebooking,cancelled,no_show. payment_status is one of unpaid,deposit_paid,paid_in_full,refund_pending,refunded. hold_kind is one of web,whatsapp_link,option. stay_portal_token_hash unique. No two rows share account_id, reference |
| reservation_items | One room line of a booking | reservation_id, unit_id, unit_type_id, room_assigned_at, rate_plan_id, status, check_in, check_out, nights, adults, children, child_ages, accommodation_idr, extra_guest_idr, cleaning_idr, discount_idr, nightly_breakdown | status is one of active,released. CHECK (check_out > check_in) |
| reservation_addons | Extras on a booking | reservation_id, addon_id, name_snapshot, pricing_mode, unit_price_idr, quantity, total_idr |   |
| blocks | Closed room dates | property_id, unit_id, block_type, start_date, end_date, reason, maintenance_order_id, created_by, released_at | block_type is one of owner_stay,maintenance,option_hold,closed,staff_use. CHECK (end_date > start_date) |
| unit_nights | One row for each taken room night. The database allows one row per room and night | unit_id, night_date, kind, hold_kind, reservation_item_id, block_id, hold_expires_at | kind is one of hold,confirmed,block. hold_kind is one of web,whatsapp_link,option. CONSTRAINT uq_unit_night UNIQUE (unit_id, night_date). CONSTRAINT chk_unit_night_owner CHECK ( ((reservation_item_id IS NOT NULL)::int + (block_id IS NOT NULL)::int) = 1 ) |
| online_checkins | Guest check-in form | reservation_id, id_document_type, id_number_enc, id_photo_r2_key, nationality, date_of_birth, arrival_time, flight_number, breakfast_time, companion_names, house_rules_accepted_at, house_rules_version, signature_r2_key, reg_card_pdf_r2_key, signer_name, signer_ip, completed_at | id_document_type is one of passport,ktp,kitas. No two rows share account_id, reservation_id |
| proposals | Offers sent to a guest | property_id, guest_id, code, token, recipient_name, recipient_email, recipient_whatsapp_e164, title, personal_note, check_in, check_out, unit_payload, optional_addons_payload, custom_discount_idr, hold_hours_on_accept, status, view_count, first_viewed_at, expires_at, accepted_reservation_id, created_by | token unique. status is one of draft,sent,viewed,accepted,expired,declined. No two rows share account_id, code |

## Payments, bills and closing

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| payment_schedules | Payment parts and due dates | reservation_id, sequence, label, amount_idr, due_date, status, paid_at, reminded_3d_at, reminded_due_at | status is one of pending,paid,cancelled,waived. No two rows share reservation_id, sequence |
| payments | Payment links and results | reservation_id, payment_schedule_id, invoice_number, provider, method, amount_idr, status, checkout_url, expires_at, provider_txn_id, raw_webhook_payload, paid_at, recorded_by | provider is one of doku,manual_bank,manual_cash,wise,card_terminal. status is one of pending,paid,expired,failed,superseded. No two rows share account_id, invoice_number |
| refunds | Refunds | reservation_id, payment_id, policy_tier_applied, calculated_refundable_idr, approved_amount_idr, method, status, reason, reference_note, approved_by, processed_at | status is one of pending,approved,processed,rejected |
| receipt_numbers | Receipt number counters | year, last_sequence | No two rows share account_id, year |
| folio_lines | Bill lines. They can never be changed | reservation_id, folio_window, business_date, line_type, category, description, amount_idr, method, payment_id, refund_id, guest_service_order_id, receipt_number, reverses_folio_line_id, created_by | folio_window is one of A,B,C. line_type is one of charge,service_charge,tax,discount,payment,refund,adjustment |
| payment_authorizations | Signed payment approvals | reservation_id, token_hash, purpose, payer_name, payer_email, amount_idr, terms_accepted_at, signature_r2_key, signer_ip, payment_id, status, expires_at, created_by | token_hash unique. purpose is one of deposit,balance,incidental_auth,damage_deposit,third_party_payer. status is one of pending,authorized_and_paid,expired,cancelled |
| tip_transactions | Tips | property_id, reservation_id, unit_id, target_pool, target_user_id, amount_idr, guest_display_name, guest_thank_you_note, invoice_number, provider_txn_id, status, paid_at, disbursed_at | target_pool is one of team_pool,housekeeping,driver_transport,kitchen_fnb,spa_therapist,named_staff. status is one of pending,paid,disbursed,expired. No two rows share account_id, invoice_number |
| cashier_shifts | Cash shifts | property_id, opened_by, closed_by, status, opened_at, closed_at, opening_float_idr, expected_cash_idr, counted_cash_idr, variance_idr, bank_total_idr, online_total_idr, notes | status is one of open,closed |
| night_audit_runs | Night closing records | property_id, business_date, run_by, in_house_count, arrivals_pending_count, departures_pending_count, unassigned_pooled_count, no_shows_marked_count, room_revenue_idr, net_cash_collected_idr, checklist_snapshot, completed_at | No two rows share account_id, property_id, business_date |
| owner_statements | Monthly villa owner statements | villa_owner_id, statement_month, occupied_nights, available_nights, gross_rental_idr, ota_commission_idr, net_rental_idr, management_fee_idr, maintenance_deductions_idr, other_deductions_idr, owner_payout_idr, line_items_snapshot, status, public_token_hash, approved_by, paid_at | status is one of draft,approved,paid. public_token_hash unique. No two rows share account_id, villa_owner_id, statement_month |

## Booking sites and calendars

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| channel_listings | Calendar links for each room | unit_id, channel, external_listing_name, import_url_enc, export_token, last_fetched_at, last_success_at, last_event_count, consecutive_failures, failure_alerted_at, drop_hold_active, is_active | channel is one of airbnb,vrbo,booking_com,other. export_token unique |
| external_events | Dates read from outside calendars | channel_listing_id, unit_id, uid, summary, start_date, end_date, is_echo, our_state_at_first_seen, payout_idr_override, missing_since, removed_at, first_seen_at, last_seen_at | No two rows share channel_listing_id, uid |
| conflicts | Clashes and broken links | unit_id, conflict_type, overlap_start, overlap_end, reservation_id, external_event_id, details, status, resolution_note, resolved_by, resolved_at | conflict_type is one of hard,soft,feed,check_listing. status is one of open,resolved,ignored |
| block_now_reminders | Tasks to close dates on a site by hand | unit_id, channel_listing_id, action, start_date, end_date, reservation_id, acknowledged_by, acknowledged_at | action is one of block_now,unblock_now |
| sync_logs | Calendar read results | channel_listing_id, status, http_status, events_parsed, duration_ms, error_message | status is one of success,drop_held,error |
| channel_connections | Channex connection for a hotel | property_id, provider, external_property_id, base_url, api_key_enc, webhook_secret_enc, webhook_token, is_active, last_push_at, last_webhook_at | provider is one of channex,generic_ari. webhook_token unique |
| channel_mappings | Matching of rooms and rates to the channel | channel_connection_id, unit_id, unit_type_id, rate_plan_id, external_room_type_id, external_rate_plan_id, markup_percent, is_active | CHECK (((unit_id IS NOT NULL)::int + (unit_type_id IS NOT NULL)::int) = 1) |
| channel_push_jobs | Updates waiting to be sent | channel_connection_id, job_kind, range_start, range_end, payload, status, attempts, next_attempt_at, last_error, sent_at | job_kind is one of availability,restrictions_and_rates,full_sync. status is one of pending,processing,sent,failed |
| channel_webhook_events | Messages received from the channel | channel_connection_id, external_event_id, event_type, payload, processing_status, reservation_id, error_message, received_at | processing_status is one of processed,conflict_raised,ignored,failed. No two rows share channel_connection_id, external_event_id |

## Housekeeping, orders, tasks and reviews

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| housekeeping_tasks | Cleaning list | property_id, unit_id, task_date, task_type, priority_score, assigned_to, status, checklist_json, inspected_by, inspected_at, notes, completed_at | task_type is one of turnover,stayover,deep_clean,pre_arrival. status is one of pending,in_progress,completed,inspected. No two rows share account_id, unit_id, task_date |
| maintenance_orders | Repair orders | property_id, unit_id, reported_by, title, description, severity, status, ooo_start_date, ooo_end_date, block_id, vendor_name, vendor_cost_idr, charge_to_owner, owner_statement_id, photo_r2_keys, resolved_at | severity is one of low,medium,high,critical_ooo. status is one of open,in_progress,resolved,cancelled |
| guest_service_catalog | Services a guest can order | property_id, code, category, name, description, pricing_unit, base_price_idr, min_pax, max_concurrent_pool, pool_key, lead_time_minutes, prior_day_cutoff_time, rules_payload, translations, is_active, sort_order | category is one of daily_breakfast,floating_breakfast,in_villa_dining,cooking_class,transport,scooter,massage_spa,yoga_shala,yoga_mat,laundry,babysitting,tour_activity,grocery_run,social_impact. pricing_unit is one of included,per_item,per_pax,per_hour,per_day,per_stay,per_kg,tariff_matrix. No two rows share account_id, property_id, code |
| guest_service_orders | Guest orders | property_id, reservation_id, catalog_item_id, requested_for_at, quantity, selections_json, total_idr, settlement_mode, payment_id, status, guest_notes | settlement_mode is one of included,folio_window_b,pay_now_qris. status is one of requested,confirmed,in_preparation,delivered,cancelled |
| operational_tasks | Staff tasks | property_id, code, unit_id, reservation_id, department, source, title_en, title_id, description_en, description_id, voice_audio_r2_key, photo_r2_keys, priority, status, assigned_to, scheduled_for, sla_due_at, escalated_at, linked_maintenance_order_id, linked_service_order_id, resolved_by, resolved_at | department is one of housekeeping,maintenance,front_desk,fnb_kitchen,transport,spa_wellness,management. source is one of guest_ai,guest_qr_order,staff_voice_ai,checklist_fail,manual. priority is one of low,normal,high,emergency. status is one of new,assigned,acknowledged,in_progress,resolved,verified,cancelled. No two rows share account_id, code |
| review_sources | Review sites and QR links | property_id, platform, external_place_id, public_review_url, qr_slug, last_synced_at, is_active | platform is one of google,airbnb,booking_com,tripadvisor,direct |
| reviews | Reviews | property_id, unit_id, reservation_id, platform, external_review_id, reviewer_name, rating, comment, reply_draft, published_reply, replied_at, is_featured_on_web, reviewed_at | No two rows share account_id, platform, external_review_id |
| support_tickets | Guest support cases | code, guest_id, reservation_id, libredesk_conversation_id, subject, status, contact_verified | status is one of open,pending_guest,resolved,closed. No two rows share account_id, code |
| ticket_messages | Messages in a support case | support_ticket_id, sender_type, sender_user_id, body, attachment_r2_keys | sender_type is one of guest,staff,ai |
| message_templates | Email and chat texts | scope_key, event_key, channel, locale, subject, body_template, is_active | channel is one of email,whatsapp. No two rows share account_id, scope_key, event_key, channel, locale |
| message_logs | Messages sent and their state | reservation_id, channel, recipient, template_key, status, provider_message_id, error_message |   |
| activity_logs | Record of changes | actor_user_id, actor_type, action, subject_type, subject_id, metadata_redacted, ip_address |   |
| search_logs | Searches, without personal data | unit_id, check_in, check_out, nights, adults, children, result, locale, display_currency | result is one of available,none_available |
| otb_snapshots | Daily picture of future bookings | snapshot_date, unit_id, stay_date, nights_booked, revenue_idr | nights_booked is one of 0, 1. No two rows share account_id, snapshot_date, unit_id, stay_date |

## Inbox, automations and AI

| Table | Holds | Fields | Rules |
| --- | --- | --- | --- |
| tenant_inboxes | Link to the shared inbox product | property_id, channel, libredesk_base_url, libredesk_inbox_id, libredesk_team_id, libredesk_api_key_enc, webhook_hmac_secret_enc, is_active | channel is one of whatsapp,email,instagram,messenger,web_widget,ota_messaging,staff_ops_whatsapp. No two rows share libredesk_base_url, libredesk_inbox_id |
| ai_agent_configs | AI settings for a hotel | property_id, brand_persona_prompt, compliance_mode, allowed_topics, blocked_topics, escalation_triggers, open_hours_json, staff_quiet_start, staff_quiet_end, default_model, escalation_model, human_takeover_timeout_mins | compliance_mode is one of hospitality_standard,regulated_health_clinic,fnb_venue. No two rows share account_id, property_id |
| ai_knowledge_documents | Hotel information files | property_id, tier, title, source_type, source_r2_key, stage_visibility, is_active | tier is one of trained_override,service_catalog,guest_compendium,general_kb. source_type is one of manual_qa,pdf,vision_ocr,docx,url. stage_visibility is one of public,confirmed_pre_arrival,checked_in_only,staff_internal |
| ai_knowledge_chunks | Searchable pieces of those files | document_id, tier, stage_visibility, chunk_index, content, embedding, search_tsv |   |
| ai_conversations | Chats and who is answering | property_id, guest_id, reservation_id, staff_user_id, channel, libredesk_conversation_id, external_thread_id, agent_role, takeover_state, taken_over_by, human_active_until, detected_locale, attribution_json, last_message_at | agent_role is one of booking,arrival,in_stay,departure,team_ops. takeover_state is one of ai_active,pending_human,human_active |
| ai_messages | Chat messages | conversation_id, role, content, tool_calls_json, model_used, input_tokens, output_tokens, latency_ms | role is one of user,assistant,staff,tool |
| ai_training_queue | Answers to review and correct | conversation_id, question_text, original_ai_answer, approved_override_answer, status, reviewed_by, promoted_document_id | status is one of pending_review,promoted_to_trained,dismissed |
| ai_token_usage_ledger | AI use and limits per month | billing_month, turns_count, gemini_input_tokens, gemini_output_tokens, claude_input_tokens, claude_output_tokens, estimated_cost_usd_micros, cap_alert_80_sent_at, cap_reached_at | No two rows share account_id, billing_month |
| whatsapp_templates | Approved WhatsApp texts | meta_template_id, name, category, language, status, header_media_type, components_json, last_synced_at | category is one of utility,marketing,authentication. status is one of approved,pending,rejected,paused. header_media_type is one of none,image,video,document. No two rows share account_id, name, language |
| automation_workflows | Timed message rules | property_id, name, trigger_event, delay_minutes, conditions_json, channel_priority, whatsapp_template_id, email_template_id, respect_quiet_hours, is_active | trigger_event is one of  hold_abandoned,booking_confirmed,pre_arrival_t7,pre_arrival_t2, checked_in_welcome,daily_breakfast_cutoff,pre_checkout_folio,post_checkout_review  |
| automation_enrollments | Which booking gets which timed message | workflow_id, reservation_id, trigger_date, scheduled_send_at, status, channel_used, completed_at | status is one of scheduled,sent,skipped_condition,failed,cancelled. No two rows share workflow_id, reservation_id, trigger_date |
| broadcast_campaigns | Offers to groups of guests | property_id, name, whatsapp_template_id, segment_filter_json, prefilled_promo_code, utm_campaign, status, scheduled_at, recipients_total, sent_count, delivered_count, read_count, attributed_bookings_count, attributed_revenue_idr, created_by | status is one of draft,scheduled,sending,completed,cancelled |
| broadcast_recipients | Result for each guest of a campaign | campaign_id, guest_id, whatsapp_e164, status, provider_message_id, clicked_at, attributed_reservation_id | status is one of queued,sent,delivered,read,failed,opted_out_skipped. No two rows share campaign_id, guest_id |

## New tables

Claude added these. Check them.

| Table | Holds | Fields | Needed by |
| --- | --- | --- | --- |
| access_tokens | Which business owns a private link or webhook address | token_hash, account_id, purpose, subject_id, expires_at, revoked_at | SAF-09 |
| stay_guests | Each person staying, for check-in and the immigration report | reservation_item_id, full_name, nationality, birth_date, id_type, id_number_enc, id_photo_key, arrived_at, left_at, reported_at | GSS-12 |
| consents | What a guest agreed to | guest_id, consent_type, text_version, channel, given_at, withdrawn_at | PRV-02 |
| import_batches | One import run | source_system, file_name, column_map, counts, status, imported_by, undone_at | IMP-01 to IMP-09 |
| import_rows | One imported line and its result | batch_id, row_number, raw_data, result, error_message, created_record | IMP-03, IMP-06 |
| platform_admins | Logins of the Rezervate team, apart from hotel staff | name, email, password_hash, totp_secret_enc, is_active | SUP-07 |
| support_grants | Time-limited support access that an owner allows | granted_by, platform_admin_id, reason, starts_at, ends_at, revoked_at | SUP-07 |

## Changes to existing tables

| Table | Change | Why |
| --- | --- | --- |
| reservations | Add ota_name, ota_reference, ota_commission_idr, payment_collector (hotel or booking site) | CHN-13, CHN-18 |
| channel_webhook_events | Add the channel revision number and the time of confirmation | CHN-10, CHN-11 |
| users | Remove the developer role. Add alert choices and quiet hours | SUP-07, NTF-11 |
| guest_service_catalog | Remove the fixed category list. Hotels name their own categories | GDE-03 |
| house_rules | No preset fine amounts | GEN-09 |
| accounts | Add data keeping periods and the list of outside services | GSS-13, PRV-03, PRV-04 |
| villa_owners | Encrypt bank account fields | OWN-01 |

## Tables kept for later modules

Doc 02 also names 10 tables for spa, clinic and restaurant modules. They are not built for Rezervate Hotels.

