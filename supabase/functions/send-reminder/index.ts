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

    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!fromEmail) {
      return new Response(JSON.stringify({ error: "FROM_EMAIL not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const now = new Date();
    const nowIso = now.toISOString();

    // For guest reminders, apply 2-minute delay: only send if scheduled_datetime + 2min <= now
    const { data: reminders, error } = await supabase
      .from("reminders")
      .select("*")
      .in("overall_status", ["scheduled"])
      .lte("scheduled_datetime", nowIso);

    if (error) throw error;

    const results = [];
    for (const reminder of reminders ?? []) {
      try {
        // Guest delay: 2 minutes after scheduled time
        if (reminder.is_guest) {
          const scheduledTime = new Date(reminder.scheduled_datetime).getTime();
          const delayMs = 2 * 60 * 1000; // 2 minutes
          if (now.getTime() < scheduledTime + delayMs) {
            // Not yet time to send, skip
            continue;
          }
        }

        // Determine plan for branding/fallback — check subscriptions first
        let planType: "guest" | "free" | "premium" = "guest";
        if (!reminder.is_guest && reminder.user_id) {
          const { data: subRow } = await supabase
            .from("subscriptions")
            .select("status, plan")
            .eq("user_id", reminder.user_id)
            .maybeSingle();
          if (subRow?.status === "active" && subRow?.plan === "premium") {
            planType = "premium";
          } else {
            const { data: planRow } = await supabase
              .from("user_plans")
              .select("plan")
              .eq("user_id", reminder.user_id)
              .maybeSingle();
            planType = planRow?.plan === "premium" ? "premium" : "free";
          }
        }

        const isPremium = planType === "premium";
        const footer = isPremium ? UNBRANDED_FOOTER : BRANDED_FOOTER;

        // Channel enforcement at send time
        if (reminder.channel && reminder.channel !== "email") {
          if (reminder.is_guest || !reminder.user_id) {
            await supabase.from("reminders").update({ status: "failed", overall_status: "failed" }).eq("id", reminder.id);
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id,
              recipient: reminder.email,
              channel: reminder.channel,
              status: "failed",
              error_message: "Non-email channel not allowed for guests",
            });
            results.push({ id: reminder.id, status: "failed", error: "channel_not_allowed" });
            continue;
          }
          if (!isPremium) {
            await supabase.from("reminders").update({ status: "failed", overall_status: "failed" }).eq("id", reminder.id);
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id,
              recipient: reminder.email,
              channel: reminder.channel,
              status: "failed",
              error_message: "Premium plan required for SMS/WhatsApp",
            });
            results.push({ id: reminder.id, status: "failed", error: "plan_required" });
            continue;
          }
        }

        // Get recipients for this reminder
        const { data: recipients } = await supabase
          .from("reminder_recipients")
          .select("*")
          .eq("reminder_id", reminder.id)
          .eq("status", "pending");

        const recipientList = (recipients && recipients.length > 0)
          ? recipients
          : [{ id: null, email: reminder.email, attempt_count: 0 }];

        const scheduledStr = new Date(reminder.scheduled_datetime).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
        });

        // ── Wallet credit check & deduction for SMS/WhatsApp ──
        let creditsDeducted = 0;
        const isSmsChannel = reminder.channel === "sms" || reminder.channel === "whatsapp";
        if (isSmsChannel && isPremium && reminder.user_id) {
          // Build SMS text to calculate segments
          const smsBranded = !isPremium;
          const smsPreviewLines: string[] = [];
          if (smsBranded) smsPreviewLines.push("RemGH Reminder:");
          if (reminder.title) smsPreviewLines.push(reminder.title);
          smsPreviewLines.push(reminder.message || "This is your scheduled reminder.");
          smsPreviewLines.push(`Time: ${scheduledStr}`);
          const smsText = smsPreviewLines.join("\n");
          const segments = Math.ceil(smsText.length / 120) || 1;
          const creditsRequired = segments * recipientList.length;

          // Check wallet balance
          const { data: wallet } = await supabase
            .from("user_wallets")
            .select("balance")
            .eq("user_id", reminder.user_id)
            .maybeSingle();

          const currentBalance = wallet?.balance ?? 0;
          if (currentBalance < creditsRequired) {
            await supabase.from("reminders").update({ status: "failed", overall_status: "failed" }).eq("id", reminder.id);
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id,
              recipient: reminder.email,
              channel: reminder.channel,
              status: "failed",
              error_message: `Insufficient credits: need ${creditsRequired}, have ${currentBalance}`,
            });
            results.push({ id: reminder.id, status: "failed", error: "insufficient_credits" });
            continue;
          }

          // Deduct credits
          await supabase.from("user_wallets")
            .update({ balance: currentBalance - creditsRequired, updated_at: new Date().toISOString() })
            .eq("user_id", reminder.user_id);
          await supabase.from("wallet_transactions").insert({
            user_id: reminder.user_id,
            type: "sms_deduction",
            amount: -creditsRequired,
            reference: reminder.id,
            metadata: { segments, recipients: recipientList.length, channel: reminder.channel },
          });
          creditsDeducted = creditsRequired;
        }

        let sentCount = 0;
        let failedCount = 0;

        for (const recipient of recipientList) {
          try {
            const emailRes = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${resendApiKey}`,
              },
              body: JSON.stringify({
                from: fromEmail,
                to: [recipient.email],
                subject: `Reminder: ${reminder.title}`,
                html: `
                  <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
                    <div style="text-align: center; margin-bottom: 24px;">
                      <span style="font-size: 36px;">⏰</span>
                    </div>
                    <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${reminder.title}</h1>
                    <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">
                      ${reminder.message || "This is your scheduled reminder."}
                    </p>
                    <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
                      <table style="width: 100%; font-size: 14px; color: #4b5563;">
                        <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td style="padding: 4px 0;">${scheduledStr}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.priority}</td></tr>
                        <tr><td style="padding: 4px 0; font-weight: 600;">Repeat</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.repeat_type}</td></tr>
                      </table>
                    </div>
                    ${footer}
                  </div>
                `,
              }),
            });

            if (emailRes.ok) {
              const resData = await emailRes.json();
              sentCount++;
              if (recipient.id) {
                await supabase.from("reminder_recipients").update({
                  status: "sent",
                  sent_at: new Date().toISOString(),
                  provider_message_id: resData.id || null,
                  attempt_count: (recipient.attempt_count || 0) + 1,
                }).eq("id", recipient.id);
              }
              await supabase.from("delivery_logs").insert({
                reminder_id: reminder.id,
                recipient: recipient.email,
                channel: "email",
                status: "sent",
                provider_response: resData.id || null,
              });
            } else {
              const errBody = await emailRes.text();
              failedCount++;
              if (recipient.id) {
                await supabase.from("reminder_recipients").update({
                  status: "failed",
                  error_message: errBody.slice(0, 500),
                  attempt_count: (recipient.attempt_count || 0) + 1,
                }).eq("id", recipient.id);
              }
              await supabase.from("delivery_logs").insert({
                reminder_id: reminder.id,
                recipient: recipient.email,
                channel: "email",
                status: "failed",
                error_message: errBody.slice(0, 500),
              });

              // Premium SMS fallback: if email failed and user has phone, try SMS
              if (isPremium && reminder.phone_number) {
                try {
                  const { data: arkeselSecret } = await supabase
                    .from("integration_secrets")
                    .select("value")
                    .eq("name", "ARKESEL_API_KEY")
                    .maybeSingle();

                  if (arkeselSecret?.value) {
                    const { data: appSettings } = await supabase
                      .from("app_settings")
                      .select("sms_sender_id")
                      .eq("id", 1)
                      .maybeSingle();

                    // Build formatted SMS text
                    const smsBranded = !isPremium;
                    const smsLines: string[] = [];
                    if (smsBranded) smsLines.push("RemGH Reminder:");
                    if (reminder.title) smsLines.push(reminder.title);
                    smsLines.push(reminder.message || "This is your scheduled reminder.");
                    smsLines.push(`Time: ${scheduledStr}`);
                    const smsFallbackText = smsLines.join("\n");

                    const smsUrl = new URL("https://sms.arkesel.com/sms/api");
                    smsUrl.searchParams.set("action", "send-sms");
                    smsUrl.searchParams.set("api_key", arkeselSecret.value);
                    smsUrl.searchParams.set("to", reminder.phone_number);
                    smsUrl.searchParams.set("from", appSettings?.sms_sender_id || "RemGH");
                    smsUrl.searchParams.set("sms", smsFallbackText);

                    const smsRes = await fetch(smsUrl.toString(), { method: "GET" });

                    const smsData = await smsRes.text();
                    await supabase.from("delivery_logs").insert({
                      reminder_id: reminder.id,
                      recipient: reminder.phone_number,
                      channel: "sms",
                      status: smsRes.ok ? "sent" : "failed",
                      provider_response: JSON.stringify({ sms_text: smsFallbackText, arkesel_response: smsData }).slice(0, 1000),
                      error_message: smsRes.ok ? null : "SMS fallback attempt",
                    });

                    if (smsRes.ok) {
                      // SMS fallback succeeded, count as sent
                      failedCount--;
                      sentCount++;
                      if (recipient.id) {
                        await supabase.from("reminder_recipients").update({
                          status: "sent",
                          sent_at: new Date().toISOString(),
                        }).eq("id", recipient.id);
                      }
                    }
                  }
                } catch (_smsErr) {
                  // SMS fallback failed silently, keep original failure
                }
              }
            }
          } catch (e) {
            failedCount++;
            if (recipient.id) {
              await supabase.from("reminder_recipients").update({
                status: "failed",
                error_message: String(e).slice(0, 500),
                attempt_count: (recipient.attempt_count || 0) + 1,
              }).eq("id", recipient.id);
            }
            await supabase.from("delivery_logs").insert({
              reminder_id: reminder.id,
              recipient: recipient.email,
              channel: "email",
              status: "failed",
              error_message: String(e).slice(0, 500),
            });
          }
        }

        // Determine overall_status
        let overallStatus = "sent";
        if (sentCount === 0 && failedCount > 0) overallStatus = "failed";
        else if (sentCount > 0 && failedCount > 0) overallStatus = "partial_failed";

        // If all SMS failed, refund credits
        if (isSmsChannel && creditsDeducted > 0 && sentCount === 0) {
          const { data: walletNow } = await supabase
            .from("user_wallets")
            .select("balance")
            .eq("user_id", reminder.user_id!)
            .maybeSingle();
          await supabase.from("user_wallets")
            .update({ balance: (walletNow?.balance ?? 0) + creditsDeducted, updated_at: new Date().toISOString() })
            .eq("user_id", reminder.user_id!);
          await supabase.from("wallet_transactions").insert({
            user_id: reminder.user_id!,
            type: "refund",
            amount: creditsDeducted,
            reference: reminder.id,
            metadata: { reason: "SMS send failed", channel: reminder.channel },
          });
        }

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

          const { data: newReminder } = await supabase.from("reminders").insert({
            user_id: reminder.user_id,
            title: reminder.title,
            message: reminder.message,
            email: reminder.email,
            scheduled_datetime: nextDate.toISOString(),
            timezone: reminder.timezone,
            repeat_type: reminder.repeat_type,
            priority: reminder.priority,
            overall_status: "scheduled",
            channel: reminder.channel,
            phone_number: reminder.phone_number,
          }).select().single();

          if (newReminder && recipients && recipients.length > 0) {
            const newRecipients = recipients.map((r: any) => ({
              reminder_id: newReminder.id,
              email: r.email,
              status: "pending",
            }));
            await supabase.from("reminder_recipients").insert(newRecipients);
          }
        }

        results.push({ id: reminder.id, status: overallStatus, sent: sentCount, failed: failedCount });
      } catch (e) {
        await supabase.from("reminders").update({ status: "failed", overall_status: "failed" }).eq("id", reminder.id);
        results.push({ id: reminder.id, status: "failed", error: String(e) });
      }
    }

    return new Response(JSON.stringify({ processed: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
