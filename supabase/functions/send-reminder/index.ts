import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BRANDED_FOOTER = `<p style="color: #9ca3af; font-size: 11px; text-align: center; margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 16px;">Sent via <a href="https://remgh.lovable.app" style="color: #6366f1; text-decoration: none;">RemGH</a> — <a href="https://remgh.lovable.app/upgrade" style="color: #6366f1; text-decoration: none;">Upgrade to remove this</a></p>`;
const UNBRANDED_FOOTER = `<p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>`;

const APP_URL = "https://remgh.lovable.app";
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL");

    if (!resendApiKey) return jsonRes({ error: "RESEND_API_KEY not configured" }, 500);
    if (!fromEmail) return jsonRes({ error: "FROM_EMAIL not configured" }, 500);

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const now = new Date();
    const nowIso = now.toISOString();

    // Only process approved or scheduled (legacy) reminders that are due
    const { data: reminders, error } = await supabase
      .from("reminders")
      .select("id, user_id, title, message, email, email_recipients, sms_recipients, delivery_channels, channel, scheduled_datetime, timezone, repeat_type, priority, is_guest, phone_number, sms_char_count, sms_segments, sms_estimated_credits, sms_schedule_status, overall_status")
      .in("overall_status", ["scheduled", "approved"])
      .lte("scheduled_datetime", nowIso)
      .order("scheduled_datetime", { ascending: true });

    if (error) throw error;

    const results = [];
    for (const reminder of reminders ?? []) {
      try {
        // Guest delay: 2 minutes
        if (reminder.is_guest) {
          const scheduledTime = new Date(reminder.scheduled_datetime).getTime();
          if (now.getTime() < scheduledTime + 2 * 60 * 1000) continue;
        }

        // Check 3-day cutoff: if more than 3 days past scheduled time, mark as done
        const scheduledMs = new Date(reminder.scheduled_datetime).getTime();
        if (now.getTime() > scheduledMs + THREE_DAYS_MS) {
          await supabase.from("reminders").update({
            status: "sent", overall_status: "sent",
          }).eq("id", reminder.id);
          results.push({ id: reminder.id, status: "expired_cutoff" });
          continue;
        }

        // Determine plan
        let planType: "guest" | "free" | "premium" = "guest";
        if (!reminder.is_guest && reminder.user_id) {
          const { data: subRow } = await supabase
            .from("subscriptions").select("status, plan").eq("user_id", reminder.user_id).maybeSingle();
          if (subRow?.status === "active" && subRow?.plan === "premium") planType = "premium";
          else {
            const { data: planRow } = await supabase
              .from("user_plans").select("plan").eq("user_id", reminder.user_id).maybeSingle();
            planType = planRow?.plan === "premium" ? "premium" : "free";
          }
        }

        const isPremium = planType === "premium";
        const footer = isPremium ? UNBRANDED_FOOTER : BRANDED_FOOTER;

        const deliveryChannels: string[] = reminder.delivery_channels ?? [reminder.channel || "email"];
        const hasEmail = deliveryChannels.includes("email");
        const hasSms = deliveryChannels.includes("sms") || deliveryChannels.includes("whatsapp");

        const smsRecipients: string[] = reminder.sms_recipients ?? [];

        // Get or create DB recipients for email
        let dbRecipients = hasEmail ? await getOrCreateEmailRecipients(supabase, reminder) : [];

        const scheduledStr = new Date(reminder.scheduled_datetime).toLocaleString("en-US", {
          dateStyle: "full", timeStyle: "short",
        });

        let emailSent = 0, emailFailed = 0;
        let smsSent = 0, smsFailed = 0;
        let smsCreditsDeducted = 0;

        // ── EMAIL SENDING (per-recipient logic) ──
        if (hasEmail && dbRecipients.length > 0) {
          for (const recipient of dbRecipients) {
            // Skip completed or stop_alerts recipients
            if (recipient.status === "completed" || recipient.stop_alerts) {
              continue;
            }

            // For acknowledged recipients: send follow-up once per day
            if (recipient.status === "acknowledged") {
              if (recipient.last_email_sent_at) {
                const lastSent = new Date(recipient.last_email_sent_at).getTime();
                const oneDayMs = 24 * 60 * 60 * 1000;
                if (now.getTime() - lastSent < oneDayMs) continue; // not yet time for follow-up
              }
            }

            // Generate action token if missing
            let actionToken = recipient.action_token;
            if (!actionToken) {
              actionToken = crypto.randomUUID();
              await supabase.from("reminder_recipients").update({ action_token: actionToken }).eq("id", recipient.id);
            }

            const isFollowUp = recipient.status === "acknowledged";
            const subject = isFollowUp
              ? `Follow-up: ${reminder.title}`
              : `Reminder: ${reminder.title}`;

            try {
              const emailRes = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendApiKey}` },
                body: JSON.stringify({
                  from: fromEmail,
                  to: [recipient.email],
                  subject,
                  html: buildEmailHtml(reminder, scheduledStr, footer, actionToken, isFollowUp),
                }),
              });

              if (emailRes.ok) {
                const resData = await emailRes.json();
                emailSent++;
                const updateData: any = {
                  last_email_sent_at: nowIso,
                  provider_message_id: resData.id || null,
                  attempt_count: (recipient.attempt_count || 0) + 1,
                  followup_count: (recipient.followup_count || 0) + (isFollowUp ? 1 : 0),
                };
                // Only update status to 'sent' if it's still pending
                if (recipient.status === "pending") {
                  updateData.status = "sent";
                  updateData.sent_at = nowIso;
                }
                await supabase.from("reminder_recipients").update(updateData).eq("id", recipient.id);
                await supabase.from("delivery_logs").insert({
                  reminder_id: reminder.id, recipient: recipient.email,
                  channel: "email", status: "sent", provider_response: resData.id || null,
                });
              } else {
                const errBody = await emailRes.text();
                emailFailed++;
                if (recipient.status === "pending") {
                  await supabase.from("reminder_recipients").update({
                    status: "failed", error_message: errBody.slice(0, 500),
                    attempt_count: (recipient.attempt_count || 0) + 1,
                  }).eq("id", recipient.id);
                }
                await supabase.from("delivery_logs").insert({
                  reminder_id: reminder.id, recipient: recipient.email,
                  channel: "email", status: "failed", error_message: errBody.slice(0, 500),
                });
              }
            } catch (e) {
              emailFailed++;
              if (recipient.status === "pending") {
                await supabase.from("reminder_recipients").update({
                  status: "failed", error_message: String(e).slice(0, 500),
                  attempt_count: (recipient.attempt_count || 0) + 1,
                }).eq("id", recipient.id);
              }
              await supabase.from("delivery_logs").insert({
                reminder_id: reminder.id, recipient: recipient.email,
                channel: "email", status: "failed", error_message: String(e).slice(0, 500),
              });
            }
          }
        }

        // ── SMS SENDING ──
        if (hasSms && smsRecipients.length > 0 && isPremium && reminder.user_id && !["scheduled", "unknown", "scheduling"].includes(reminder.sms_schedule_status || "not_scheduled")) {
          const smsText = buildSmsText(reminder, scheduledStr, isPremium);
          const segments = Math.ceil(smsText.length / 120) || 1;
          const creditsRequired = segments * smsRecipients.length;

          const { data: wallet } = await supabase
            .from("user_wallets").select("balance").eq("user_id", reminder.user_id).maybeSingle();
          const currentBalance = wallet?.balance ?? 0;

          if (currentBalance < creditsRequired) {
            smsFailed = smsRecipients.length;
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id, recipient: smsRecipients.join(","),
              channel: "sms", status: "failed",
              error_message: `Insufficient credits: need ${creditsRequired}, have ${currentBalance}`,
            });
          } else {
            await supabase.from("user_wallets")
              .update({ balance: currentBalance - creditsRequired, updated_at: nowIso })
              .eq("user_id", reminder.user_id);
            await supabase.from("wallet_transactions").insert({
              user_id: reminder.user_id, type: "sms_deduction",
              amount: -creditsRequired, reference: reminder.id,
              metadata: { segments, recipients: smsRecipients.length, channel: "sms" },
            });
            smsCreditsDeducted = creditsRequired;

            const { data: arkeselSecret } = await supabase
              .from("integration_secrets").select("value").eq("name", "ARKESEL_API_KEY").maybeSingle();
            const { data: appSettings } = await supabase
              .from("app_settings").select("sms_sender_id").eq("id", 1).maybeSingle();

            if (!arkeselSecret?.value) {
              smsFailed = smsRecipients.length;
              await supabase.from("delivery_logs").insert({
                reminder_id: reminder.id, recipient: smsRecipients.join(","),
                channel: "sms", status: "failed", error_message: "ARKESEL_API_KEY not configured",
              });
            } else {
              for (const phone of smsRecipients) {
                try {
                  const smsUrl = new URL("https://sms.arkesel.com/sms/api");
                  smsUrl.searchParams.set("action", "send-sms");
                  smsUrl.searchParams.set("api_key", arkeselSecret.value);
                  smsUrl.searchParams.set("to", phone);
                  smsUrl.searchParams.set("from", appSettings?.sms_sender_id || "RemGH");
                  smsUrl.searchParams.set("sms", smsText);
                  const smsRes = await fetch(smsUrl.toString(), { method: "GET" });
                  const smsData = await smsRes.text();
                  if (smsRes.ok) smsSent++; else smsFailed++;
                  await supabase.from("delivery_logs").insert({
                    reminder_id: reminder.id, recipient: phone, channel: "sms",
                    status: smsRes.ok ? "sent" : "failed",
                    provider_response: JSON.stringify({ sms_text: smsText, arkesel_response: smsData }).slice(0, 1000),
                    error_message: smsRes.ok ? null : smsData.slice(0, 500),
                  });
                } catch (smsErr) {
                  smsFailed++;
                  await supabase.from("delivery_logs").insert({
                    reminder_id: reminder.id, recipient: phone, channel: "sms",
                    status: "failed", error_message: String(smsErr).slice(0, 500),
                  });
                }
              }
            }

            if (smsCreditsDeducted > 0 && smsSent === 0 && smsFailed > 0) {
              const { data: walletNow } = await supabase
                .from("user_wallets").select("balance").eq("user_id", reminder.user_id!).maybeSingle();
              await supabase.from("user_wallets")
                .update({ balance: (walletNow?.balance ?? 0) + smsCreditsDeducted, updated_at: nowIso })
                .eq("user_id", reminder.user_id!);
              await supabase.from("wallet_transactions").insert({
                user_id: reminder.user_id!, type: "refund", amount: smsCreditsDeducted,
                reference: reminder.id, metadata: { reason: "All SMS sends failed", channel: "sms" },
              });
            }
          }
        } else if (hasSms && !["scheduled", "unknown", "scheduling"].includes(reminder.sms_schedule_status || "not_scheduled") && (!isPremium || !reminder.user_id)) {
          smsFailed = smsRecipients.length;
          await supabase.from("delivery_logs").insert({
            reminder_id: reminder.id, recipient: (smsRecipients[0] || reminder.email),
            channel: "sms", status: "failed",
            error_message: "Premium plan required for SMS or user not authenticated",
          });
        }

        // Determine overall status
        const totalSent = emailSent + smsSent;
        const totalFailed = emailFailed + smsFailed;

        // Check if all recipients are done (completed/stop_alerts)
        const { data: allRecs } = await supabase
          .from("reminder_recipients")
          .select("status, stop_alerts")
          .eq("reminder_id", reminder.id);
        
        const allDone = allRecs?.every(r => r.status === "completed" || r.stop_alerts);
        
        let overallStatus = "sent";
        if (allDone) {
          overallStatus = "sent";
        } else if (totalSent === 0 && totalFailed > 0) {
          overallStatus = "failed";
        } else if (totalSent > 0 && totalFailed > 0) {
          overallStatus = "partial_sent";
        } else if (totalSent === 0 && totalFailed === 0) {
          // No emails sent this cycle (all skipped) — keep current status for follow-ups
          overallStatus = reminder.overall_status;
        }

        // Only finalize status if past 3-day cutoff or all done
        if (allDone || now.getTime() > scheduledMs + THREE_DAYS_MS) {
          await supabase.from("reminders").update({
            status: overallStatus === "sent" ? "sent" : "failed",
            overall_status: overallStatus,
          }).eq("id", reminder.id);
        } else {
          // Keep as approved/scheduled for future follow-up cycles
          // But update status tracking
          if (totalSent > 0 || totalFailed > 0) {
            await supabase.from("reminders").update({
              status: overallStatus === "sent" ? "sent" : "failed",
              overall_status: overallStatus,
            }).eq("id", reminder.id);
          }
        }

        // Handle recurring
        if (overallStatus === "sent" && allDone && reminder.repeat_type !== "none") {
          const nextDate = new Date(reminder.scheduled_datetime);
          if (reminder.repeat_type === "daily") nextDate.setDate(nextDate.getDate() + 1);
          else if (reminder.repeat_type === "weekly") nextDate.setDate(nextDate.getDate() + 7);
          else if (reminder.repeat_type === "monthly") nextDate.setMonth(nextDate.getMonth() + 1);

          const hasSmsInChannels = deliveryChannels.includes("sms") || deliveryChannels.includes("whatsapp");
          const recurStatus = hasSmsInChannels ? "pending_approval" : "scheduled";

          const { data: newReminder } = await supabase.from("reminders").insert({
            user_id: reminder.user_id, title: reminder.title, message: reminder.message,
            email: reminder.email, scheduled_datetime: nextDate.toISOString(),
            timezone: reminder.timezone, repeat_type: reminder.repeat_type,
            priority: reminder.priority, overall_status: recurStatus, status: recurStatus,
            channel: reminder.channel, delivery_channels: deliveryChannels,
            email_recipients: reminder.email_recipients, sms_recipients: reminder.sms_recipients,
            phone_number: reminder.phone_number,
            sms_char_count: reminder.sms_char_count, sms_segments: reminder.sms_segments,
            sms_estimated_credits: reminder.sms_estimated_credits,
          }).select().single();

          if (newReminder && hasEmail) {
            const emailRecs = reminder.email_recipients ?? [reminder.email];
            const newRecipients = emailRecs.map((e: string) => ({
              reminder_id: newReminder.id, email: e, status: "pending",
            }));
            await supabase.from("reminder_recipients").insert(newRecipients);
          }
        }

        results.push({ id: reminder.id, status: overallStatus, emailSent, emailFailed, smsSent, smsFailed });
      } catch (e) {
        await supabase.from("reminders").update({ status: "failed", overall_status: "failed" }).eq("id", reminder.id);
        results.push({ id: reminder.id, status: "failed", error: String(e) });
      }
    }

    return jsonRes({ processed: results.length, results });
  } catch (error) {
    return jsonRes({ error: String(error) }, 500);
  }
});

// ── Helpers ──

async function getOrCreateEmailRecipients(supabase: any, reminder: any) {
  const { data: existing } = await supabase
    .from("reminder_recipients")
    .select("id, email, status, stop_alerts, last_email_sent_at, action_token, attempt_count, followup_count")
    .eq("reminder_id", reminder.id);

  if (existing && existing.length > 0) return existing;

  // Create from email_recipients or fallback to reminder.email
  const emails: string[] = reminder.email_recipients?.length
    ? reminder.email_recipients
    : [reminder.email];

  const rows = emails.map((e: string) => ({
    reminder_id: reminder.id,
    email: e,
    status: "pending",
  }));

  const { data: created } = await supabase
    .from("reminder_recipients")
    .insert(rows)
    .select();

  return created ?? [];
}

function jsonRes(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildEmailHtml(reminder: any, scheduledStr: string, footer: string, actionToken: string, isFollowUp: boolean) {
  const ackUrl = `${APP_URL}/rsvp/acknowledge?token=${actionToken}`;
  const completeUrl = `${APP_URL}/rsvp/complete?token=${actionToken}`;
  const calendarUrl = `${APP_URL}/calendar/reminder?token=${actionToken}`;

  const heading = isFollowUp
    ? `Follow-up: ${reminder.title}`
    : reminder.title;

  const intro = isFollowUp
    ? `You acknowledged this reminder. Were you able to complete it?`
    : (reminder.message || "This is your scheduled reminder.");

  return `
    <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
      <div style="text-align: center; margin-bottom: 24px;"><span style="font-size: 36px;">${isFollowUp ? "🔔" : "⏰"}</span></div>
      <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${heading}</h1>
      <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">${intro}</p>
      <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table style="width: 100%; font-size: 14px; color: #4b5563;">
          <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td style="padding: 4px 0;">${scheduledStr}</td></tr>
          <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.priority}</td></tr>
          <tr><td style="padding: 4px 0; font-weight: 600;">Repeat</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.repeat_type}</td></tr>
        </table>
      </div>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 28px 0 20px;">
        <tr>
          <td align="center">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 0 5px;">
                  <a href="${ackUrl}" style="display: inline-block; padding: 12px 20px; background: #6366f1; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">👍 Acknowledge</a>
                </td>
                <td style="padding: 0 5px;">
                  <a href="${completeUrl}" style="display: inline-block; padding: 12px 20px; background: #22c55e; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">✅ Complete</a>
                </td>
                <td style="padding: 0 5px;">
                  <a href="${calendarUrl}" style="display: inline-block; padding: 12px 20px; background: #3b82f6; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">📅 Add to Calendar</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <p style="color: #9ca3af; font-size: 12px; text-align: center;">Click <b>Acknowledge</b> to confirm you've seen this, or <b>Complete</b> to stop future reminders.</p>
      ${footer}
    </div>`;
}

function buildSmsText(reminder: any, scheduledStr: string, isPremium: boolean) {
  const lines: string[] = [];
  if (!isPremium) lines.push("RemGH Reminder:");
  if (reminder.title) lines.push(reminder.title);
  lines.push(reminder.message || "This is your scheduled reminder.");
  lines.push(`Time: ${scheduledStr}`);
  return lines.join("\n");
}
