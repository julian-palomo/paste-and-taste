# The sign-in code comes from the root domain

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

[Resend sends the sign-in code](2026-11-25-resend-for-the-sign-in-code.md)
chose `Paste & Taste <login@mail.pasteandtaste.app>`: a subdomain, as Resend's
[domains page](https://resend.com/docs/dashboard/domains/introduction)
recommends "to isolate your sending reputation and to clearly communicate your
intent to your recipients". The login runs in development only, so nobody but
the owner has had these emails yet
([#94](https://github.com/julian-palomo/paste-and-taste/issues/94) deploys it).

On 26 Nov 2026 the owner decided the address should be
`login@pasteandtaste.app`, the app's own domain, because the subdomain in the
middle of it only adds complexity ("el mail ahí solo añade complejidad").

What Resend asks of a domain, read on 30 Nov 2026:

- The records are the ones the domain's **Records** tab shows
  ([manage domains](https://resend.com/docs/dashboard/domains/manage-domains)).
  For `pasteandtaste.app`, with Cloudflare as the DNS host, the owner's run of
  1 Dec 2026 showed three, under the domain added: a TXT record on
  `resend._domainkey` and CNAME records on `send` and `rsend`. A code sent
  then had its envelope sender on `rsend.pasteandtaste.app`. "The Return-Path
  is set when the domain is created and cannot be changed afterwards"
  ([custom return path](https://resend.com/docs/dashboard/domains/custom-return-path)).
- A domain is not renamed: what can be changed on one is its TLS and tracking
  options (manage domains). Moving the sender means adding
  `pasteandtaste.app` beside `mail.pasteandtaste.app`; the free plan has 3
  domains ([pricing](https://resend.com/pricing)).
- An MX record on `send` doesn't touch the root domain's own: "MX records only
  impact the subdomain they are associated to"
  ([MX records](https://resend.com/docs/knowledge-base/how-do-i-avoid-conflicting-with-my-mx-records)).
  So a mailbox on `pasteandtaste.app` later can still have its MX records.

DMARC needs nothing new. A receiver looks first at `_dmarc` before the
address's own domain, which is now `_dmarc.pasteandtaste.app`, the record the
25 Nov record added; and the envelope sender, on `rsend.pasteandtaste.app` in
the owner's run, has the same Organizational Domain as the address, which is
the relaxed alignment DMARC uses unless the record asks for strict
([RFC 9989](https://www.rfc-editor.org/rfc/rfc9989.txt), sections 3.2.10.1,
4.7 and 4.10.1, read 27 Nov 2026). That run got `dmarc=pass`.

## Decision

The sign-in code is sent from **`Paste & Taste <login@pasteandtaste.app>`**,
through the domain `pasteandtaste.app` verified in the app's own Resend
account, with a sending key limited to that domain. Everything else in the
25 Nov record stands: Resend, the app's own account, the free plan, no
reply-to, and the API calling Resend with `fetch`.

## Alternatives considered

- **Staying on `mail.pasteandtaste.app`**: what Resend recommends, and the
  codes' sending reputation stays apart from anything else the domain sends.
  The owner finds the subdomain in the address a complication for whoever
  reads it.
- **Another subdomain**, such as `login.pasteandtaste.app`: the same
  separation with a shorter address, and still a subdomain in the middle.

## Consequences

- **What is given up:** the codes' sending reputation is no longer apart. If
  the app later sends other email from `pasteandtaste.app`, such as news or
  reminders, its bounces and complaints count against the same domain as the
  codes. Accepted because today the codes are the only email the app sends;
  other kinds of email can go out from a subdomain of their own when they
  come.
- The owner moves the sender once, in the order
  `docs/deploying-the-api.md` gives, so sending never stops: the new domain
  and key first, a run, then the old key, domain and DNS records removed.
- A mailbox on the root domain later must leave `send`, `rsend` and
  `resend._domainkey` as they are.
