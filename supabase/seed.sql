-- Launch data from the business brief. Specs the brief did not provide are
-- left NULL so the site shows "to be confirmed" until the owner fills them in.
insert into public.vehicles (slug, make, model, trim, transmission_fr, transmission_en, daily_rate_cents, deposit_cents, min_days, status,
  headline_fr, headline_en, is_published)
values ('bmw-m4-competition', 'BMW', 'M4', 'Competition', 'Automatique', 'Automatic', 45000, 400000, 1, 'available',
  'La performance M, sans compromis.', 'M performance, uncompromised.', true)
on conflict (slug) do nothing;

-- Bookings stay closed until the owner confirms insurance and legal review in Admin → Settings.
insert into public.settings (key, value) values ('booking', '{"bookingsEnabled": false}'::jsonb) on conflict (key) do nothing;

-- Starting-point agreement template. NOT legally reviewed: it is a structure to
-- give to a Quebec lawyer, not a finished contract. Bracketed notes must be
-- completed or removed. legal_reviewed stays false until the owner marks it.
insert into public.agreement_templates (name, version, is_active, legal_reviewed, body_fr, body_en)
values ('standard', 1, true, false,
$fr$## Contrat de location de véhicule

**Ébauche à faire réviser par un juriste avant utilisation.**

Entre **{{business_legal_name}}** ({{business_name}}), {{business_address}}, {{business_phone}}, {{business_email}} (le « Loueur »)

et **{{renter_name}}**, {{renter_address}}, {{renter_email}}, {{renter_phone}}, permis no {{licence_number}} ({{licence_jurisdiction}}), expirant le {{licence_expires_on}} (le « Locataire »).

## 1. Véhicule et durée

Véhicule : {{vehicle}}, NIV {{vehicle_vin}}, immatriculation {{vehicle_plate}}.

Réservation {{reservation_reference}}. Prise en charge : {{pickup_at}}. Retour : {{return_at}} ({{billable_days}} jour(s) facturable(s)).

## 2. Prix et dépôt de garantie

Prix total de la location, taxes incluses : {{rental_total}}.

Dépôt de garantie : {{deposit}}, sous forme d'autorisation (blocage) sur la carte de crédit du Locataire. Il ne s'agit pas d'un prélèvement. Le Loueur ne peut prélever un montant sur ce dépôt que pour des frais prévus au présent contrat, documentés et communiqués au Locataire, qui peut les contester avant le prélèvement. Le solde non utilisé est libéré.

## 3. Conducteur et utilisation

Seul le Locataire, âgé d'au moins {{min_age}} ans, peut conduire le véhicule, sauf conducteur additionnel autorisé par écrit. Il est interdit d'utiliser le véhicule pour la course, sur piste, pour le remorquage, en sous-location, pour le transport rémunéré ou sous l'influence de l'alcool ou de drogues.

Territoire autorisé : {{geographic_restriction}}

Kilométrage inclus : {{km_per_day}} km par jour. Kilomètre supplémentaire : {{excess_km_fee}}.

## 4. Assurance

[À compléter avec le courtier ou l'assureur du Loueur : couverture offerte, franchise, exigences d'assurance du Locataire (incluant, le cas échéant, l'avenant F.A.Q. no 27), et ce qui n'est pas couvert. Ne rien affirmer ici qui n'a pas été confirmé par écrit par l'assureur.]

## 5. État du véhicule

Une inspection avec photos est faite à la prise en charge et au retour, et signée par les deux parties. Les dommages constatés au retour qui ne figuraient pas à l'inspection de départ sont documentés et communiqués au Locataire, qui peut présenter ses observations.

## 6. Frais

- Retour tardif : {{late_fee_per_hour}} par heure.
- Nettoyage excessif : {{cleaning_fee}}.
- Fumer dans le véhicule : {{smoking_fee}}.
- Clé perdue : {{lost_key_fee}}.
- Contraventions, péages et frais de remorquage engagés pendant la location.

## 7. Annulation

Annulation sans frais jusqu'à {{free_cancellation_hours}} heures avant la prise en charge. [Conditions au-delà de ce délai à compléter et à faire réviser.]

## 8. Renseignements personnels

Les renseignements et documents du Locataire servent uniquement à la vérification de son admissibilité et à l'exécution du contrat, conformément à la politique de confidentialité du Loueur.

## 9. Signature électronique

Les parties conviennent que la signature électronique du présent contrat a la même valeur qu'une signature manuscrite.$fr$,
$en$## Vehicle Rental Agreement

**Draft to be reviewed by a lawyer before use.**

Between **{{business_legal_name}}** ({{business_name}}), {{business_address}}, {{business_phone}}, {{business_email}} (the "Owner")

and **{{renter_name}}**, {{renter_address}}, {{renter_email}}, {{renter_phone}}, licence no. {{licence_number}} ({{licence_jurisdiction}}), expiring {{licence_expires_on}} (the "Renter").

## 1. Vehicle and term

Vehicle: {{vehicle}}, VIN {{vehicle_vin}}, plate {{vehicle_plate}}.

Reservation {{reservation_reference}}. Pickup: {{pickup_at}}. Return: {{return_at}} ({{billable_days}} billable day(s)).

## 2. Price and security deposit

Total rental price, taxes included: {{rental_total}}.

Security deposit: {{deposit}}, as an authorization (hold) on the Renter's credit card. It is not a charge. The Owner may capture an amount from this deposit only for charges provided for in this agreement, documented and communicated to the Renter, who may dispute them before capture. Any unused balance is released.

## 3. Driver and use

Only the Renter, aged at least {{min_age}}, may drive the vehicle, unless an additional driver is authorized in writing. The vehicle may not be used for racing, on a track, for towing, subletting, paid transport, or under the influence of alcohol or drugs.

Permitted territory: {{geographic_restriction}}

Included mileage: {{km_per_day}} km per day. Each additional kilometre: {{excess_km_fee}}.

## 4. Insurance

[To be completed with the Owner's broker or insurer: coverage provided, deductible, the Renter's insurance requirements (including the Q.E.F. No. 27 endorsement where applicable), and what is not covered. State nothing here that the insurer has not confirmed in writing.]

## 5. Vehicle condition

An inspection with photos is done at pickup and at return, and signed by both parties. Damage found at return that was not recorded at pickup is documented and communicated to the Renter, who may respond.

## 6. Charges

- Late return: {{late_fee_per_hour}} per hour.
- Excessive cleaning: {{cleaning_fee}}.
- Smoking in the vehicle: {{smoking_fee}}.
- Lost key: {{lost_key_fee}}.
- Tickets, tolls and towing incurred during the rental.

## 7. Cancellation

Free cancellation up to {{free_cancellation_hours}} hours before pickup. [Terms after that point to be completed and reviewed.]

## 8. Personal information

The Renter's information and documents are used only to verify eligibility and perform this agreement, in line with the Owner's privacy policy.

## 9. Electronic signature

The parties agree that signing this agreement electronically has the same effect as a handwritten signature.$en$)
on conflict (name, version) do nothing;
