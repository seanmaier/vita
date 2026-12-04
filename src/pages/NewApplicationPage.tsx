import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { AppLanguage, BaseProfile, JobLead } from '#shared/types.ts';
import { LANG_FLAGS, LANGUAGE_LABELS } from '#shared/utils/language.ts';
import { useProfiles } from '../api/profiles';
import type { LanguageProfiles } from '../api/languageProfiles';
import { QueryState } from '../components/QueryState';
import { useApplicationMutations } from '../api/applications';
import { fetchLead, updateLead } from '../utils/api';
import { FeaturedProjectsPicker } from '../components/FeaturedProjectsPicker';
import { MobilePanelSwitch } from '../components/MobilePanelSwitch';
import { BasicsFields } from '../components/applicationForm/BasicsFields';
import { CoverLetterParagraphs } from '../components/applicationForm/CoverLetterParagraphs';
import { CheckboxField, Field } from '../components/applicationForm/fields';
import { editSaveBtn, nafInput, nafOptional, nafRow, newAppBody, newAppForm, newAppPage } from '../styles/formStyles';
import { ChooseBaseProfileScreen, NewApplicationHeader } from './newApplication/ChooseBaseProfileScreen';
import { JsonPreviewPanel } from './newApplication/JsonPreviewPanel';
import { newApplicationConfig, type NewApplicationForm } from './newApplication/newApplicationConfig';

export function NewApplicationPage() {
  return (
    <QueryState query={useProfiles()}>
      {({ baseProfiles, languages }) => (
        <NewApplicationContent baseProfiles={baseProfiles.filter((p) => !p.deletedAt)} languages={languages} />
      )}
    </QueryState>
  );
}

function NewApplicationContent({
  baseProfiles,
  languages,
}: {
  baseProfiles: BaseProfile[];
  languages: LanguageProfiles;
}) {
  const navigate = useNavigate();
  const { save: saveApplication } = useApplicationMutations();
  const [step, setStep] = useState<'select-profile' | 'form'>(baseProfiles.length > 0 ? 'select-profile' : 'form');
  const [mobilePanel, setMobilePanel] = useState<'form' | 'json'>('form');

  // Opened from a job lead ("Create application"): the lead is loaded once so its
  // company/role/url seed the form, and the application is linked back to it on save.
  const [searchParams] = useSearchParams();
  const leadIdParam = searchParams.get('leadId');
  const leadId = leadIdParam === null ? null : Number(leadIdParam);
  const [lead, setLead] = useState<JobLead | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);

  const [form, setForm] = useState<NewApplicationForm>(() => ({
    company: '',
    role: '',
    url: '',
    language: 'en',
    font: 'sans',
    baseProfileId: undefined,
    // Set once a base profile is chosen (or skipped) — except when there are
    // none to choose from, so the form shows right away and needs it now.
    featuredIds: baseProfiles.length === 0 ? languages.en.projects.map((p) => p.id) : [],
    hasCoverLetter: false,
    dateISO: '',
    subjectRole: '',
    paragraphs: [''],
  }));
  const update = (patch: Partial<NewApplicationForm>) => setForm((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (leadId === null || !Number.isInteger(leadId)) return;
    let cancelled = false;
    fetchLead(leadId)
      .then((l) => {
        if (cancelled) return;
        setLead(l);
        setForm((prev) => ({ ...prev, company: l.company ?? '', role: l.title, url: l.url }));
      })
      .catch((e) => {
        if (!cancelled) setLeadError(e instanceof Error ? e.message : 'Loading the job lead failed.');
      });
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  const selectedBaseProfile = form.baseProfileId ? baseProfiles.find((p) => p.id === form.baseProfileId) : undefined;
  const profile = selectedBaseProfile?.profile ?? languages[form.language];

  const chooseProfile = (bp: BaseProfile) => {
    update({ baseProfileId: bp.id, language: bp.language, featuredIds: bp.profile.projects.map((p) => p.id) });
    setStep('form');
  };

  // Without a base profile the application uses the chosen language's
  // default profile, so the language is picked here rather than in the form.
  const skipProfile = (language: AppLanguage) => {
    update({ baseProfileId: undefined, language, featuredIds: languages[language].projects.map((p) => p.id) });
    setStep('form');
  };

  if (step === 'select-profile') {
    return <ChooseBaseProfileScreen baseProfiles={baseProfiles} onChoose={chooseProfile} onSkip={skipProfile} />;
  }

  const config = newApplicationConfig(form);
  const canSave = form.company.trim() !== '' && form.role.trim() !== '';

  const save = () => {
    if (!canSave) return;
    saveApplication.mutate(config, {
      onSuccess: async () => {
        if (lead) {
          try {
            await updateLead(lead.id, { applicationId: config.id, status: 'applied' });
          } catch (e) {
            alert(e instanceof Error ? e.message : 'Linking the job lead failed.');
          }
        }
        navigate(`/application/${config.id}`);
      },
      onError: (e) => alert(e.message),
    });
  };

  return (
    <div className={newAppPage}>
      <NewApplicationHeader />

      {lead && (
        <p className="font-mono text-[11px] text-ink-3 mt-0 mb-4">
          From lead:{' '}
          <a className="text-accent no-underline hover:underline" href={lead.url} target="_blank" rel="noreferrer">
            {lead.title}
          </a>
        </p>
      )}
      {leadError && <p className="font-mono text-[11px] text-status-rejected mt-0 mb-4">{leadError}</p>}

      <MobilePanelSwitch
        value={mobilePanel}
        onChange={setMobilePanel}
        options={[
          { value: 'form', label: 'form' },
          { value: 'json', label: 'JSON' },
        ]}
      />

      <div className={newAppBody}>
        <div className={`${newAppForm} ${mobilePanel === 'form' ? '' : 'max-lg:hidden'}`}>
          <Field label="Base profile">
            <div className="flex items-center gap-2.5">
              <span className="font-sans text-[13px] text-ink-invert flex items-center gap-1.5">
                {selectedBaseProfile ? (
                  <>
                    <span className="text-[13px] leading-none">{LANG_FLAGS[selectedBaseProfile.language]}</span>
                    {selectedBaseProfile.name}
                  </>
                ) : (
                  <span className={nafOptional}>
                    {LANG_FLAGS[form.language]} {LANGUAGE_LABELS[form.language]} default
                  </span>
                )}
              </span>
              <button
                className="font-mono text-[10.5px] bg-transparent text-ink-3 border border-rule rounded px-2 py-[3px] cursor-pointer hover:text-accent hover:border-accent"
                onClick={() => setStep('select-profile')}
              >
                change
              </button>
            </div>
          </Field>

          <BasicsFields value={form} onChange={update} />

          <Field label="Featured projects">
            <FeaturedProjectsPicker
              projects={profile.projects}
              featuredIds={form.featuredIds}
              onChange={(featuredIds) => update({ featuredIds })}
            />
          </Field>

          <CheckboxField
            label="Include cover letter"
            checked={form.hasCoverLetter}
            onChange={(hasCoverLetter) => update({ hasCoverLetter })}
          />
          {form.hasCoverLetter && (
            <>
              <div className={nafRow}>
                <Field label="Cover letter date">
                  <input
                    type="date"
                    className={nafInput}
                    value={form.dateISO}
                    onChange={(e) => update({ dateISO: e.target.value })}
                  />
                </Field>
                <Field label="Subject role" hint="(if different)">
                  <input
                    className={nafInput}
                    placeholder="defaults to Role"
                    value={form.subjectRole}
                    onChange={(e) => update({ subjectRole: e.target.value })}
                  />
                </Field>
              </div>
              <CoverLetterParagraphs paragraphs={form.paragraphs} onChange={(paragraphs) => update({ paragraphs })} />
            </>
          )}

          <button
            className={editSaveBtn}
            style={{ opacity: canSave ? 1 : 0.4, cursor: canSave ? 'pointer' : 'not-allowed' }}
            onClick={save}
            disabled={!canSave || saveApplication.isPending}
          >
            Save application
          </button>
        </div>

        <JsonPreviewPanel config={config} className={mobilePanel === 'json' ? '' : 'max-lg:hidden'} />
      </div>
    </div>
  );
}
