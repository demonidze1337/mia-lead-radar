import { useEffect, useMemo, useState } from 'react';
import { BrainCircuit, Check, MessageCircle, Sparkles, Wand2 } from 'lucide-react';
import {
  api, type AuditResult, type Lead, type RadarProfile, type RoleplayReply, type RoleplayReview,
} from '../api/client';
import {
  Badge, EmptyState, FieldLabel, HelpTip, Panel, SectionTitle, Select, SpinnerButton,
} from '../components/ui';
import { useI18n } from '../i18n';
import { getUICopy } from '../i18n/copy';

export default function ConsultantView() {
  const { t, language } = useI18n();
  const copy = useMemo(() => getUICopy(language), [language]);
  const [tab, setTab] = useState<'audit' | 'roleplay'>('audit');
  const [radars, setRadars] = useState<RadarProfile[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [radarID, setRadarID] = useState(0);
  const [leadID, setLeadID] = useState(0);
  const [question, setQuestion] = useState('');
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);
  const [patchBusy, setPatchBusy] = useState(false);
  const [patchApplied, setPatchApplied] = useState(false);
  const [sellerReply, setSellerReply] = useState('');
  const [dialog, setDialog] = useState<RoleplayReply[]>([]);
  const [roleplayBusy, setRoleplayBusy] = useState(false);
  const [review, setReview] = useState<RoleplayReview | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.listRadars(), api.listLeads({ limit: 100 })])
      .then(([radarList, leadList]) => {
        setRadars(radarList);
        setLeads(leadList.leads);
        const radar = radarList.find((item) => item.is_active) ?? radarList[0];
        if (radar) setRadarID(radar.id);
        let stored = 0;
        try {
          stored = Number(sessionStorage.getItem('mia_roleplay_lead') ?? 0);
        } catch {
          // ignore
        }
        const lead = leadList.leads.find((item) => item.id === stored) ?? leadList.leads[0];
        if (lead) setLeadID(lead.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const selectedLead = useMemo(() => leads.find((lead) => lead.id === leadID), [leads, leadID]);

  const moodLabel = (mood: string) => {
    switch (mood) {
      case 'interested':
        return copy.moodInterested;
      case 'skeptical':
        return copy.moodSkeptical;
      case 'busy':
        return copy.moodBusy;
      case 'ready_to_call':
        return copy.moodReady;
      default:
        return mood;
    }
  };

  const runAudit = async () => {
    if (!radarID) return;
    setAuditBusy(true);
    setError('');
    setPatchApplied(false);
    try {
      setAudit(await api.audit(radarID, question));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuditBusy(false);
    }
  };

  const applyPatch = async () => {
    if (!audit?.apply_radar_settings) return;
    setPatchBusy(true);
    setError('');
    try {
      await api.applyPatch(radarID, audit.apply_radar_settings);
      setPatchApplied(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPatchBusy(false);
    }
  };

  const sendRoleplay = async () => {
    if (!selectedLead || !sellerReply.trim()) return;
    const text = sellerReply.trim();
    setRoleplayBusy(true);
    setError('');
    try {
      const reply = await api.roleplay(selectedLead.radar_id, selectedLead.id, text);
      setDialog((current) => [...current, reply]);
      setSellerReply('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRoleplayBusy(false);
    }
  };

  const coach = async () => {
    if (!selectedLead) return;
    setReviewBusy(true);
    setError('');
    try {
      setReview(await api.reviewRoleplay(selectedLead.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div>
      <SectionTitle
        eyebrow={copy.eyebrowConsultant}
        title={t('consultant')}
        subtitle={t('consultantSubtitle')}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn ${tab === 'audit' ? 'border-accent/60 bg-accent/12 text-accent' : ''}`}
          onClick={() => setTab('audit')}
        >
          <BrainCircuit className="h-4 w-4" /> {copy.tabAudit}
        </button>
        <HelpTip text={copy.help.audit} />
        <button
          type="button"
          className={`btn ${tab === 'roleplay' ? 'border-accent/60 bg-accent/12 text-accent' : ''}`}
          onClick={() => setTab('roleplay')}
        >
          <MessageCircle className="h-4 w-4" /> {copy.tabRoleplay}
        </button>
        <HelpTip text={copy.help.roleplay} />
      </div>

      {error && (
        <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      {tab === 'audit' ? (
        <div className="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
          <Panel className="space-y-4 p-5">
            <div>
              <FieldLabel label={copy.selectRadar} />
              <Select
                className="w-full"
                value={radarID}
                onChange={(event) => setRadarID(Number(event.target.value))}
              >
                {radars.map((radar) => (
                  <option key={radar.id} value={radar.id}>
                    {radar.name} (v{radar.version})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel label={t('question')} help={copy.help.audit} />
              <textarea
                className="field min-h-32 resize-y"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={copy.auditPlaceholder}
              />
            </div>
            <SpinnerButton
              loading={auditBusy}
              disabled={!radarID}
              className="btn-primary w-full"
              onClick={() => void runAudit()}
            >
              <Wand2 className="h-4 w-4" /> {t('audit')}
            </SpinnerButton>
          </Panel>

          <Panel className="p-5">
            {!audit ? (
              <EmptyState text={t('empty')} hint={copy.auditEmptyHint} />
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-accent/30 bg-accent/10 p-4 text-sm leading-relaxed text-ink-text">
                  {audit.reply}
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('diagnosis')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{audit.diagnosis}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t('recommendations')}
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-200">
                    {audit.recommendations.map((item) => (
                      <li key={item} className="flex gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {audit.apply_radar_settings && (
                  <div className="rounded-xl border border-sky/35 bg-sky/10 p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="cyan">{copy.applyPatchTitle}</Badge>
                      <span className="text-xs text-slate-300">
                        {audit.apply_radar_settings.summary}
                      </span>
                    </div>
                    {audit.apply_radar_settings.description && (
                      <p className="mb-3 text-xs leading-relaxed text-slate-300">
                        {audit.apply_radar_settings.description}
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn-primary w-full"
                      disabled={patchBusy || patchApplied}
                      onClick={() => void applyPatch()}
                    >
                      {patchApplied ? (
                        <>
                          <Check className="h-4 w-4" /> {t('saved')}
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" /> {t('apply')}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[0.75fr_1.25fr]">
          <Panel className="space-y-4 p-5">
            <div>
              <FieldLabel label={copy.selectLead} help={copy.help.roleplay} />
              <Select
                className="w-full"
                value={leadID}
                onChange={(event) => setLeadID(Number(event.target.value))}
              >
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    #{lead.id} · {lead.chat_title || 'Telegram'} · {lead.score}
                  </option>
                ))}
              </Select>
            </div>
            {selectedLead && (
              <div className="rounded-xl border border-line bg-raised/70 p-3.5 text-sm leading-relaxed text-slate-200">
                <p className="mb-1.5 text-xs text-muted">
                  {selectedLead.chat_title || 'Telegram'} · {selectedLead.lang.toUpperCase()}
                </p>
                {selectedLead.text}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className="btn flex-1"
                onClick={() => void coach()}
                disabled={reviewBusy || !selectedLead}
              >
                {t('coachReview')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDialog([]);
                  setReview(null);
                }}
              >
                {copy.resetDialog}
              </button>
            </div>
            {review && (
              <div className="space-y-2 rounded-xl border border-violet-400/35 bg-violet-400/10 p-3.5 text-xs">
                <Badge tone="violet">{review.score} / 100</Badge>
                <p className="text-emerald-300">
                  <b>{t('strengths')}:</b> {review.strengths.join(' · ')}
                </p>
                <p className="text-amber-200">
                  <b>{t('weaknesses')}:</b> {review.weaknesses.join(' · ')}
                </p>
                <p className="border-t border-white/10 pt-2 leading-relaxed text-slate-200">
                  {review.improved_text}
                </p>
              </div>
            )}
          </Panel>

          <Panel className="flex min-h-[58vh] flex-col p-4">
            <div className="flex-1 space-y-3 overflow-y-auto">
              {dialog.length === 0 ? (
                <EmptyState text={t('empty')} hint={copy.roleplayEmptyHint} />
              ) : (
                dialog.map((reply, index) => (
                  <div
                    key={index}
                    className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm border border-accent/30 bg-accent/12 p-3.5 text-sm leading-relaxed text-ink-text"
                  >
                    {reply.message}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone="mint">{moodLabel(reply.mood)}</Badge>
                      <span>{reply.hidden_note}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 flex gap-2 border-t border-line pt-3">
              <input
                className="field flex-1"
                value={sellerReply}
                onChange={(event) => setSellerReply(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void sendRoleplay();
                }}
                placeholder={copy.roleplayPlaceholder}
              />
              <SpinnerButton
                loading={roleplayBusy}
                disabled={!selectedLead || !sellerReply.trim()}
                className="btn-primary"
                onClick={() => void sendRoleplay()}
              >
                {t('send')}
              </SpinnerButton>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
