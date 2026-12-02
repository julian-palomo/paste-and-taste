import type { ReactNode } from "react";
import type { Messages } from "../i18n/i18n.ts";

// What the app keeps about a person, why, for how long, who processes it and
// how to have it deleted. It takes only its texts: no session, cookie or API,
// so anyone can read it, signed in or not. The figures in its texts (90 days,
// 5 minutes, 15 minutes, 7 days) are the code's and the services' own: when
// one changes there, change it in en.json and es.json too.
// <h1> carries no class: tests match it exactly.

const link = "text-accent underline underline-offset-4 transition-colors hover:text-text";

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-bold">{heading}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function PrivacyView({ messages: m }: { messages: Messages }) {
  return (
    <article className="flex flex-col gap-8 text-body">
      <div className="flex flex-col gap-2">
        <h1>{m.privacyHeading}</h1>
        <p className="text-small text-text-muted">{m.privacyUpdated}</p>
        <p>{m.privacyIntro}</p>
      </div>
      <Section heading={m.privacyWhoHeading}>
        <p>{m.privacyWho}</p>
      </Section>
      <Section heading={m.privacyKeptHeading}>
        <List
          items={[
            m.privacyKeptAccount,
            m.privacyKeptRecipes,
            m.privacyKeptSessions,
            m.privacyKeptPasskeys,
            m.privacyKeptCodes,
            m.privacyKeptLimits,
            m.privacyKeptInvitations,
          ]}
        />
        <p>{m.privacyKeptExpiry}</p>
        <p>{m.privacyKeptLogs}</p>
        <p>{m.privacyKeptPreviewLogs}</p>
      </Section>
      <Section heading={m.privacyCookiesHeading}>
        <p>{m.privacyCookiesIntro}</p>
        <List
          items={[
            m.privacyCookieSession,
            m.privacyCookieDontRemember,
            m.privacyCookiePasskey,
            m.privacyCookieSignIn,
            m.privacyCookieDraft,
          ]}
        />
        <p>{m.privacyCookiesNoBanner}</p>
      </Section>
      <Section heading={m.privacyProcessorsHeading}>
        <p>{m.privacyProcessorsIntro}</p>
        <List items={[m.privacyCloudflare, m.privacyNeon, m.privacyResend]} />
        <p>
          {m.privacyGmail}{" "}
          <a className={link} href="https://policies.google.com/privacy">
            {m.privacyGmailPolicy}
          </a>
        </p>
        <p>{m.privacyNoOneElse}</p>
      </Section>
      <Section heading={m.privacyBasesHeading}>
        <List
          items={[
            m.privacyBasesService,
            m.privacyBasesSafety,
            m.privacyBasesSession,
            m.privacyBasesConsent,
          ]}
        />
      </Section>
      <Section heading={m.privacyRightsHeading}>
        <p>{m.privacyRights}</p>
        <p>{m.privacyDelete}</p>
        <p>{m.privacyHistory}</p>
        <p>
          {m.privacyComplain}{" "}
          <a className={link} href="https://www.aepd.es/">
            {m.privacyAepd}
          </a>{" "}
          {m.privacyComplainOr}{" "}
          <a className={link} href="https://ico.org.uk/make-a-complaint/">
            {m.privacyIco}
          </a>
          .
        </p>
      </Section>
    </article>
  );
}
