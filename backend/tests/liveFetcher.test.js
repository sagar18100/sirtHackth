import { describe, expect, it } from 'vitest';
import { fetchSchemeLive, validateFetchedPageText } from '../src/services/liveFetcher.js';

const sampleScheme = {
  slug: 'sample-scheme',
  name: 'Sample Scholarship Scheme (SSS)',
  nameHi: 'नमूना छात्रवृत्ति योजना',
  sourceLanguage: 'en',
  officialUrl: 'https://example.gov.in/scheme',
};

function makeHtmlResponse(html, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: () => 'text/html; charset=utf-8',
    },
    text: async () => html,
  };
}

describe('Live Fetcher & Validation Gate', () => {
  it('succeeds when HTTP 200 HTML contains scheme name and eligibility section', async () => {
    const html = `
      <html><body>
        <script>console.log("ignore");</script>
        <h1>Sample Scholarship Scheme (SSS)</h1>
        <h2>Eligibility Criteria</h2>
        <p>Students whose annual family income is below Rs. 3,50,000 are eligible to apply for this scholarship.</p>
      </body></html>
    `;

    const res = await fetchSchemeLive(sampleScheme, {
      fetchImpl: async () => makeHtmlResponse(html, 200),
    });

    expect(res.ok).toBe(true);
    expect(res.text).toContain('Eligibility Criteria');
    expect(res.text).not.toContain('console.log');
  });

  it('treats HTTP 500 error as FAILED', async () => {
    const res = await fetchSchemeLive(sampleScheme, {
      fetchImpl: async () => makeHtmlResponse('Server Error', 500),
    });

    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('http_error');
  });

  it('treats fetch taking longer than timeout (10s) as FAILED', async () => {
    const slowFetch = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      });

    const res = await fetchSchemeLive(sampleScheme, {
      timeoutMs: 25,
      fetchImpl: slowFetch,
    });

    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('timeout');
  });

  it('treats empty SPA shell (<div id="root"></div>) as FAILED', async () => {
    const res = await fetchSchemeLive(sampleScheme, {
      fetchImpl: async () => makeHtmlResponse('<html><body><div id="root"></div></body></html>', 200),
    });

    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('empty_or_js_only');
  });

  it('treats 200 HTML lacking scheme name as FAILED', async () => {
    const html = `
      <html><body>
        <h1>Unrelated Portal Notice</h1>
        <p>Eligibility criteria for general citizens applying for government services across India are listed below in detail.</p>
      </body></html>
    `;

    const res = await fetchSchemeLive(sampleScheme, {
      fetchImpl: async () => makeHtmlResponse(html, 200),
    });

    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('missing_scheme_name');
  });

  it('treats 200 HTML lacking eligibility section as FAILED', async () => {
    const html = `
      <html><body>
        <h1>Sample Scholarship Scheme (SSS)</h1>
        <p>The Ministry released an annual statistical report on total funds disbursed across all states during the previous financial year.</p>
      </body></html>
    `;

    const res = await fetchSchemeLive(sampleScheme, {
      fetchImpl: async () => makeHtmlResponse(html, 200),
    });

    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('missing_eligibility_section');
  });

  it('validates Hindi pages using Hindi scheme name and Hindi eligibility keywords', () => {
    const hiScheme = { ...sampleScheme, sourceLanguage: 'hi' };

    const validHi = validateFetchedPageText(
      'नमूना छात्रवृत्ति योजना के अंतर्गत पात्रता की शर्तें निम्नलिखित हैं: आवेदक छात्र की पारिवारिक आय निर्धारित सीमा से कम होनी चाहिए।',
      hiScheme
    );
    expect(validHi.ok).toBe(true);

    const invalidHi = validateFetchedPageText(
      'नमूना छात्रवृत्ति योजना के अंतर्गत वार्षिक बजट और कुल लाभार्थियों की संख्या की जानकारी नीचे दी गई है।',
      hiScheme
    );
    expect(invalidHi.ok).toBe(false);
    expect(invalidHi.errorType).toBe('missing_eligibility_section');
  });
});
