import React from 'react';
import { useTranslation } from 'react-i18next';

export default function FooterInfoBox() {
  const { t } = useTranslation();

  return (
    <footer className="about-footer" id="about">
      <div className="about-footer-inner">
        <h2>{t('footerInfo.aboutTitle')}</h2>
        <p>{t('footerInfo.line1')}</p>
        <p>{t('footerInfo.line2')}</p>
        <p>{t('footerInfo.line3')}</p>
        <p className="about-contact">
          {t('footerInfo.contactLabel')}{' '}
          <a href={`mailto:${t('footerInfo.contactEmail')}`}>
            {t('footerInfo.contactEmail')}
          </a>
        </p>
        <p className="about-copy">
          <small>{t('footerInfo.copyright')}</small>
        </p>
      </div>
    </footer>
  );
}
