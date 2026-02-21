import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BRANDED_FOOTER = `<p style="color: #9ca3af; font-size: 11px; text-align: center; margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 16px;">Sent via <a href="https://remgh.lovable.app" style="color: #6366f1; text-decoration: none;">RemGH</a> — <a href="https://remgh.lovable.app/upgrade" style="color: #6366f1; text-decoration: none;">Upgrade to remove this</a></p>`;
const UNBRANDED_FOOTER = `<p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>`;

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
      .select("*")
      .in("overall_status", ["scheduled", "approved"])
      .lte("scheduled_datetime", nowIso);

    if (error) throw error;

    const results = [];
    for (const reminder of reminders ?? []) {
      try {
        // Guest delay: 2 minutes
        if (reminder.is_guest) {
          const scheduledTime = new Date(reminder.scheduled_datetime).getTime();
          if (now.getTime() < scheduledTime + 2 * 60 * 1000) continue;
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

        // Get email recipients
        const emailRecipients: string[] = reminder.email_recipients ?? [];
        const smsRecipients: string[] = reminder.sms_recipients ?? [];

        // Fallback: get from reminder_recipients table
        const { data: dbRecipients } = await supabase
          .from("reminder_recipients")
          .select("*")
          .eq("reminder_id", reminder.id)
          .eq("status", "pending");

        const emailRecipientList = hasEmail
          ? (dbRecipients && dbRecipients.length > 0
              ? dbRecipients
              : emailRecipients.length > 0
                ? emailRecipients.map(e => ({ id: null, email: e, attempt_count: 0 }))
                : [{ id: null, email: reminder.email, attempt_count: 0 }])
          : [];

        const scheduledStr = new Date(reminder.scheduled_datetime).toLocaleString("en-US", {
          dateStyle: "full", timeStyle: "short",
        });

        let emailSent = 0, emailFailed = 0;
        let smsSent = 0, smsFailed = 0;
        let smsCreditsDeducted = 0;

        // ── EMAIL SENDING ──
        if (hasEmail && emailRecipientList.length > 0) {
          for (const recipient of emailRecipientList) {
            try {
              const emailRes = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendApiKey}` },
                body: JSON.stringify({
                  from: fromEmail,
                  to: [recipient.email],
                  subject: `Reminder: ${reminder.title}`,
                  html: buildEmailHtml(reminder, scheduledStr, footer),
                }),
              });

              if (emailRes.ok) {
                const resData = await emailRes.json();
                emailSent++;
                if (recipient.id) {
                  await supabase.from("reminder_recipients").update({
                    status: "sent", sent_at: new Date().toISOString(),
                    provider_message_id: resData.id || null,
                    attempt_count: (recipient.attempt_count || 0) + 1,
                  }).eq("id", recipient.id);
                }
                await supabase.from("delivery_logs").insert({
                  reminder_id: reminder.id, recipient: recipient.email,
                  channel: "email", status: "sent", provider_response: resData.id || null,
                });
              } else {
                const errBody = await emailRes.text();
                emailFailed++;
                if (recipient.id) {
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
              if (recipient.id) {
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
        if (hasSms && smsRecipients.length > 0 && isPremium && reminder.user_id) {
          const smsText = buildSmsText(reminder, scheduledStr, isPremium);
          const segments = Math.ceil(smsText.length / 120) || 1;
          const creditsRequired = segments * smsRecipients.length;

          // Check wallet
          const { data: wallet } = await supabase
            .from("user_wallets").select("balance").eq("user_id", reminder.user_id).maybeSingle();
          const currentBalance = wallet?.balance ?? 0;

          if (currentBalance < creditsRequired) {
            // Insufficient credits - fail SMS portion
            smsFailed = smsRecipients.length;
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id, recipient: smsRecipients.join(","),
              channel: "sms", status: "failed",
              error_message: `Insufficient credits: need ${creditsRequired}, have ${currentBalance}`,
            });
          } else {
            // Deduct credits
            await supabase.from("user_wallets")
              .update({ balance: currentBalance - creditsRequired, updated_at: new Date().toISOString() })
              .eq("user_id", reminder.user_id);
            await supabase.from("wallet_transactions").insert({
              user_id: reminder.user_id, type: "sms_deduction",
              amount: -creditsRequired, reference: reminder.id,
              metadata: { segments, recipients: smsRecipients.length, channel: "sms" },
            });
            smsCreditsDeducted = creditsRequired;

            // Send SMS via Arkesel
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

                  if (smsRes.ok) {
                    smsSent++;
                  } else {
                    smsFailed++;
                  }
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

            // Refund if all SMS failed
            if (smsCreditsDeducted > 0 && smsSent === 0 && smsFailed > 0) {
              const { data: walletNow } = await supabase
                .from("user_wallets").select("balance").eq("user_id", reminder.user_id!).maybeSingle();
              await supabase.from("user_wallets")
                .update({ balance: (walletNow?.balance ?? 0) + smsCreditsDeducted, updated_at: new Date().toISOString() })
                .eq("user_id", reminder.user_id!);
              await supabase.from("wallet_transactions").insert({
                user_id: reminder.user_id!, type: "refund", amount: smsCreditsDeducted,
                reference: reminder.id, metadata: { reason: "All SMS sends failed", channel: "sms" },
              });
            }
          }
        } else if (hasSms && (!isPremium || !reminder.user_id)) {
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
        let overallStatus = "sent";
        if (totalSent === 0 && totalFailed > 0) overallStatus = "failed";
        else if (totalSent > 0 && totalFailed > 0) overallStatus = "partial_sent";

        await supabase.from("reminders").update({
          status: overallStatus === "sent" ? "sent" : "failed",
          overall_status: overallStatus,
        }).eq("id", reminder.id);

        // Handle recurring
        if (overallStatus === "sent" && reminder.repeat_type !== "none") {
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

function jsonRes(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildEmailHtml(reminder: any, scheduledStr: string, footer: string) {
  return `
    <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
      <div style="text-align: center; margin-bottom: 24px;"><span style="font-size: 36px;">⏰</span></div>
      <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${reminder.title}</h1>
      <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">${reminder.message || "This is your scheduled reminder."}</p>
      <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table style="width: 100%; font-size: 14px; color: #4b5563;">
          <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td style="padding: 4px 0;">${scheduledStr}</td></tr>
          <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.priority}</td></tr>
          <tr><td style="padding: 4px 0; font-weight: 600;">Repeat</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.repeat_type}</td></tr>
        </table>
      </div>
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
