import { createServerSupabase } from './supabase-server';

export const DEFAULT_ADMIN_PARTNER_RULES = [
    {
        event_type: 'partner_onboarding_started',
        sound: 'default',
        templateName: 'Partner Started Onboarding 🤝',
        templateType: 'partner_onboarding',
        content: '🤝 {partner_name} ({partner_phone}) just started onboarding on the Partner App (Tier: {tier}). Follow up if they need assistance finishing.',
        variables: ['partner_name', 'partner_phone', 'tier'],
    },
    {
        event_type: 'partner_application_submitted',
        sound: 'complete',
        templateName: 'New Partner Application — Interview Needed 📋',
        templateType: 'partner_onboarding',
        content: '📋 New Partner Request! {partner_name} ({partner_phone}) submitted onboarding details ({skills}, {pincodes}) & moved to Interview Stage. Open Applications Queue to call.',
        variables: ['partner_name', 'partner_phone', 'skills', 'pincodes', 'experience'],
    },
];

/**
 * Idempotently ensure Admin push templates & triggers exist for partner onboarding events.
 */
export async function ensureAdminPartnerTriggers(supabaseClient = null) {
    const supabase = supabaseClient || createServerSupabase();
    if (!supabase) throw new Error('Supabase client unavailable');

    const { data: existingTriggers } = await supabase
        .from('notification_triggers')
        .select('id, event_type, channel, audience');

    const { data: existingTemplates } = await supabase
        .from('notification_templates')
        .select('id, name, channel');

    const created = [];

    for (const rule of DEFAULT_ADMIN_PARTNER_RULES) {
        const hasAdminTrigger = (existingTriggers || []).some(
            (t) =>
                t.event_type === rule.event_type &&
                t.channel === 'push' &&
                Array.isArray(t.audience) &&
                t.audience.includes('admins')
        );

        if (hasAdminTrigger) continue;

        let tmpl = (existingTemplates || []).find(
            (t) => t.name === rule.templateName && t.channel === 'push'
        );

        if (!tmpl) {
            const { data: insertedTmpl, error: tmplErr } = await supabase
                .from('notification_templates')
                .insert({
                    name: rule.templateName,
                    channel: 'push',
                    type: rule.templateType,
                    content: rule.content,
                    variables: rule.variables,
                    is_default: false,
                })
                .select()
                .single();
            if (tmplErr) throw tmplErr;
            tmpl = insertedTmpl;
        }

        const { data: insertedTrigger, error: trigErr } = await supabase
            .from('notification_triggers')
            .insert({
                event_type: rule.event_type,
                channel: 'push',
                template_id: tmpl.id,
                audience: ['admins'],
                delay_minutes: 0,
                is_active: true,
                sound: rule.sound,
            })
            .select()
            .single();

        if (trigErr) throw trigErr;
        created.push(insertedTrigger);
    }

    return { createdCount: created.length, created };
}
