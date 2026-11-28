# Items to review with professionals before launch

This platform was built with Quebec requirements **in mind**. It does not make
the business compliant by itself, and nothing in the code or this document is legal,
tax or insurance advice. Each item below needs to be confirmed by the right
professional. Admin → Settings → Compliance has a checkbox for the main items. Tick a
box only once you have written confirmation.

## Insurance (broker or insurer)

- [ ] Commercial insurance that covers renting the vehicle to third parties. A personal
      policy normally does not.
- [ ] What the renter must carry, and whether the **Q.E.F. No. 27** endorsement (liability
      for damage to non-owned vehicles) applies or is required. This is a setting
      (Eligibility → Require Q.E.F. No. 27). The site only asks for it if you turn it on.
- [ ] Deductibles, exclusions (track use, unlisted drivers, territory), and the
      wording of the Insurance section of the agreement. The template leaves that
      section as a bracketed placeholder on purpose.
- [ ] Minimum age and years licensed. The defaults (25 years old, 3 years licensed) are
      placeholders, so set what your insurer requires.

## Registration and vehicle (SAAQ)

- [ ] Whether the vehicle's registration class and plate allow commercial rental, and
      any rental-specific obligations.

## Taxes (accountant)

- [ ] GST (5%) and QST (9.975%) registration and numbers. These are configured in
      Settings → Taxes, and every tax line is marked "not confirmed".
- [ ] The **Quebec specific duty on road vehicle rentals**, set by default at $3 per day for
      rentals under 31 days. Check whether it applies to your business, whether it is
      taxable, and how to show it.
- [ ] Whether taxes apply to deposit captures or incident charges, and how to
      document them.

## Rental agreement (lawyer)

- [ ] Review the seeded template (Admin → Content → Agreement templates). It is a
      **starting structure, not a finished contract**, and it is flagged as not
      legally reviewed.
- [ ] Consumer protection (Quebec *Consumer Protection Act*): disclosure of the total
      price, charges and cancellation terms. Check the cancellation policy in
      particular.
- [ ] **Charter of the French language:** contracts of adhesion and the related
      documents must be given in French first. A different language can only be used
      at the express wish of the parties, after the French version was provided. The
      signing page shows French first, but have a lawyer confirm the process, especially
      the English version.
- [ ] Rules for deposit captures and incident charges. The platform requires a
      documented incident, a contract clause, a calculation, evidence, notice to the
      renter with time to respond, and staff approval before any capture. Confirm these
      steps and timelines are adequate. The platform never automatically
      takes a percentage of the deposit and never determines liability.
- [ ] Validity of the e-signature process (typed name with explicit consent, stored
      with a hash of the exact text, the time, IP address and browser) under the *Act
      to establish a legal framework for information technology*.
- [ ] Site pages: Terms, Privacy and Rental policies (Admin → Content). They show a
      "draft" notice to visitors until the owner marks them reviewed.

## Privacy (Law 25)

- [ ] Name a **person in charge of the protection of personal information** and publish
      their title and contact details (Settings → Business → Privacy officer).
- [ ] Do a **privacy impact assessment**, especially for storing driver's licences and
      insurance documents, and for any transfer outside Quebec. Supabase, Stripe,
      Resend and Vercel may process data outside Quebec, so choose Canadian regions
      where available and document the assessment.
- [ ] Retention period (Settings → Compliance → Document retention, 24 months by
      default). The daily retention job deletes documents after that period.
- [ ] A process for access and correction requests (`privacy_requests` table), and a
      **confidentiality incident register** (`privacy_incidents` table, owner-only).
- [ ] Consent wording on the sign-up, booking and document pages, and the cookie
      notice if you add analytics. The platform sets no tracking cookies.

## Payments

- [ ] Stripe account approval for vehicle rentals and deposit holds, and **IC+ pricing**
      if you want extended (up to 30-day) authorizations.
- [ ] A chargeback and dispute process. Disputes move the reservation to "Disputed"
      and are logged.

## Content honesty (already enforced)

- No reviews are shown unless they are real, approved, and published with the
  customer's consent.
- No invented statistics, availability or vehicle specifications. Unknown specs show
  as "to be confirmed".
- No payment, hold or refund is shown as done until Stripe confirms it.
