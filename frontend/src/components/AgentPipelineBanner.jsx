import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

const PIPELINE_STEPS = [
  { key: 'fetch', icon: '🌐' },
  { key: 'extract', icon: '🔍' },
  { key: 'decide', icon: '⚙️' },
  { key: 'plan', icon: '✅' },
];

export default function AgentPipelineBanner() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);
  const [activeStep, setActiveStep] = useState('fetch');

  return (
    <section className="pipeline-banner fade-in" aria-label={t('pipeline.title')}>
      <div className="pipeline-header">
        <div className="pipeline-title-row">
          <span className="pipeline-pulse-badge" aria-hidden="true">
            🤖
          </span>
          <h3 className="pipeline-heading">{t('pipeline.title')}</h3>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
        >
          {expanded ? t('pipeline.toggleHide') : t('pipeline.toggleShow')}
        </button>
      </div>

      {expanded && (
        <>
          <div className="pipeline-grid" role="tablist" aria-label={t('pipeline.title')}>
            {PIPELINE_STEPS.map((step) => {
              const isSelected = activeStep === step.key;
              return (
                <button
                  key={step.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`pipeline-step-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => setActiveStep(step.key)}
                >
                  <div className="pipeline-step-top">
                    <span className="pipeline-step-icon" aria-hidden="true">
                      {step.icon}
                    </span>
                    <span className="pipeline-step-title">
                      {t(`pipeline.steps.${step.key}.title`)}
                    </span>
                  </div>
                  <p className="pipeline-step-short">
                    {t(`pipeline.steps.${step.key}.short`)}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pipeline-detail-bar" role="tabpanel">
            <strong>{t(`pipeline.steps.${activeStep}.title`)}:</strong>{' '}
            <span>{t(`pipeline.steps.${activeStep}.detail`)}</span>
          </div>
        </>
      )}
    </section>
  );
}
