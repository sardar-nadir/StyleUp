import Link from "next/link";

const SUPPORT_EMAIL = "styleuptech@gmail.com";

export const TERMS_INTRODUCTION = (
  <>
    <p>
      Welcome to StyleUp. These Terms of Service govern your access to and use
      of the StyleUp platform, including its website, features and related
      services.
    </p>
    <p>
      By accessing or using StyleUp, you agree to these Terms. If you do not
      agree, please do not use the platform.
    </p>
  </>
);

export const TERMS_SECTIONS = [
  {
    id: "about-styleup",
    title: "About StyleUp",
    body: (
      <>
        <p>
          StyleUp is a connected beauty ecosystem that enables clients to
          discover beauty professionals, explore inspiration, share professional
          content and arrange beauty appointments.
        </p>
        <p>
          StyleUp provides the technology that facilitates these connections.
          Unless expressly stated otherwise, beauty services are provided by
          independent professionals and businesses, not by StyleUp itself.
        </p>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "Eligibility",
    body: (
      <>
        <p>
          You must be at least 18 years old to create an account or
          independently enter into a booking through StyleUp.
        </p>
        <p>
          By creating an account, you confirm that the information you provide
          is accurate and that you are legally permitted to use the platform.
        </p>
      </>
    ),
  },
  {
    id: "your-account-and-glowid",
    title: "Your Account and GlowID",
    body: (
      <>
        <p>Your GlowID is your unique identity within StyleUp.</p>
        <p>You agree to:</p>
        <ul>
          <li>Provide accurate and current account information.</li>
          <li>Maintain the confidentiality of your account credentials.</li>
          <li>Avoid impersonating another person or business.</li>
          <li>
            Use a GlowID that does not infringe another party&#39;s rights.
          </li>
          <li>
            Notify StyleUp if you become aware of unauthorized account access.
          </li>
        </ul>
        <p>
          GlowIDs must not be sold, transferred or used for fraudulent or
          misleading purposes without authorization from StyleUp.
        </p>
      </>
    ),
  },
  {
    id: "beauty-worlds",
    title: "Beauty Worlds",
    body: (
      <>
        <p>
          StyleUp provides a connected experience across multiple Beauty Worlds.
        </p>
        <p>
          Features and booking capabilities may vary between Worlds, locations
          and stages of platform development.
        </p>
        <p>
          Some Beauty Worlds may be available for exploration or interest
          registration before appointment booking becomes available.
        </p>
        <p>
          Joining a waitlist does not guarantee a particular launch date,
          appointment or service availability.
        </p>
      </>
    ),
  },
  {
    id: "glowfeed-and-community-content",
    title: "GlowFeed and Community Content",
    body: (
      <>
        <p>
          GlowFeed allows users to discover beauty inspiration, professional
          portfolios and service-linked Looks.
        </p>
        <p>
          Users who publish or upload content are responsible for ensuring that
          their content:
        </p>
        <ul>
          <li>Is accurate and not misleading.</li>
          <li>Does not infringe intellectual property or privacy rights.</li>
          <li>Is uploaded with the appropriate permissions.</li>
          <li>
            Does not contain unlawful, abusive, discriminatory or harmful
            material.
          </li>
          <li>Complies with applicable laws.</li>
        </ul>
        <p>
          StyleUp may remove or restrict content that violates these Terms or
          creates a safety, legal or security concern.
        </p>
      </>
    ),
  },
  {
    id: "professional-accounts-and-responsibilities",
    title: "Professional Accounts and Responsibilities",
    body: (
      <>
        <p>Beauty professionals using StyleUp are responsible for:</p>
        <ul>
          <li>Maintaining accurate professional and business information.</li>
          <li>
            Providing accurate service descriptions, pricing and availability.
          </li>
          <li>Managing appointment requests and confirmed bookings.</li>
          <li>Delivering services professionally and safely.</li>
          <li>
            Obtaining and maintaining all required licenses, permits,
            qualifications and insurance.
          </li>
          <li>
            Complying with applicable health, sanitation, safety and
            professional regulations.
          </li>
          <li>
            Obtaining appropriate consent before publishing client photographs.
          </li>
          <li>
            Respecting the privacy of client information and reference images.
          </li>
        </ul>
        <p>
          Professionals must only offer services that they are legally qualified
          and authorized to perform.
        </p>
        <p>
          Creating a professional profile on StyleUp does not constitute an
          endorsement, certification or guarantee of qualifications by StyleUp.
        </p>
      </>
    ),
  },
  {
    id: "client-responsibilities",
    title: "Client Responsibilities",
    body: (
      <>
        <p>Clients agree to:</p>
        <ul>
          <li>Provide accurate booking and contact information.</li>
          <li>Select services appropriate to their needs.</li>
          <li>
            Communicate relevant service requirements to the professional.
          </li>
          <li>Attend confirmed appointments on time.</li>
          <li>Cancel appointments they cannot attend.</li>
          <li>Treat professionals and other users respectfully.</li>
          <li>
            Upload reference images only where they have permission to use them.
          </li>
        </ul>
        <p>
          Clients are encouraged to verify professional qualifications and
          suitability before receiving services.
        </p>
      </>
    ),
  },
  {
    id: "appointment-booking",
    title: "Appointment Booking",
    body: (
      <>
        <p>
          StyleUp enables clients to request appointments through professional
          profiles and service-linked Looks.
        </p>
        <p>
          An appointment request is not a confirmed appointment until its status
          indicates confirmation.
        </p>
        <p>
          Availability displayed on the platform may change as appointments are
          requested, confirmed or cancelled.
        </p>
        <p>
          Professionals are responsible for maintaining accurate schedules and
          responding to booking requests.
        </p>
        <p>
          Where applicable, a Look selected during booking may be attached to
          the appointment as a visual reference. A reference image communicates
          your desired result but does not guarantee an identical outcome.
        </p>
      </>
    ),
  },
  {
    id: "cancellations-and-missed-appointments",
    title: "Cancellations and Missed Appointments",
    body: (
      <>
        <p>
          Clients and professionals may cancel appointments using the available
          platform functionality.
        </p>
        <p>
          Unconfirmed appointment requests may expire if they are not accepted
          within the applicable confirmation period.
        </p>
        <p>
          Users are encouraged to communicate changes promptly and respect the
          time of others.
        </p>
        <p>
          Any applicable cancellation charges, deposits or refund arrangements
          must be clearly communicated and agreed upon before they are applied,
          and must comply with applicable law.
        </p>
      </>
    ),
  },
  {
    id: "pricing-and-payments",
    title: "Pricing and Payments",
    body: (
      <>
        <p>
          Service prices are determined by the independent professionals
          offering those services.
        </p>
        <p>
          Clients should review the displayed service price and confirm any
          additional charges with the professional before receiving a service.
        </p>
        <p>
          Where StyleUp does not provide integrated payment processing, payment
          arrangements are made directly between the client and the
          professional.
        </p>
        <p>
          StyleUp is not responsible for independently negotiated charges,
          payment arrangements or refunds between clients and professionals,
          except where required by applicable law.
        </p>
        <p>
          Additional payment terms may apply when integrated payment
          functionality becomes available.
        </p>
      </>
    ),
  },
  {
    id: "travelling-professionals",
    title: "Travelling Professionals",
    body: (
      <>
        <p>
          Certain professionals may offer services at a client&#39;s requested
          location.
        </p>
        <p>
          Clients and professionals are responsible for confirming the service
          address, accessibility, applicable travel arrangements and any
          additional charges before the appointment.
        </p>
        <p>
          Both parties are expected to maintain a safe and appropriate
          environment for the delivery of services.
        </p>
      </>
    ),
  },
  {
    id: "user-content-and-intellectual-property",
    title: "User Content and Intellectual Property",
    body: (
      <>
        <p>
          Users retain ownership of the original content they upload to StyleUp.
        </p>
        <p>
          By uploading content, you grant StyleUp a non-exclusive, royalty-free
          license to store, process, reproduce and display that content as
          reasonably necessary to operate and provide the platform&#39;s
          features, consistent with its intended visibility and our{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
        <p>
          This permission does not transfer ownership of your content to
          StyleUp.
        </p>
        <p>
          The StyleUp brand, logos, platform design, software and original
          platform materials are owned by or licensed to StyleUp and are
          protected by applicable intellectual property laws.
        </p>
      </>
    ),
  },
  {
    id: "prohibited-activities",
    title: "Prohibited Activities",
    body: (
      <>
        <p>You must not use StyleUp to:</p>
        <ul>
          <li>Engage in fraudulent, deceptive or unlawful activities.</li>
          <li>Impersonate another person or business.</li>
          <li>Harass, threaten or discriminate against others.</li>
          <li>Publish unauthorized personal information or photographs.</li>
          <li>Create fake or misleading bookings.</li>
          <li>Send spam or distribute malicious software.</li>
          <li>
            Attempt to access another user&#39;s account without permission.
          </li>
          <li>Circumvent platform security.</li>
          <li>Scrape or harvest user information without authorization.</li>
          <li>Interfere with the operation or security of the platform.</li>
        </ul>
      </>
    ),
  },
  {
    id: "account-suspension-and-termination",
    title: "Account Suspension and Termination",
    body: (
      <>
        <p>
          StyleUp may restrict, suspend or terminate account access where
          reasonably necessary in response to:
        </p>
        <ul>
          <li>Violations of these Terms.</li>
          <li>Fraudulent or unlawful activity.</li>
          <li>Security threats.</li>
          <li>Misleading professional information.</li>
          <li>Conduct that threatens the safety or rights of other users.</li>
        </ul>
        <p>Users may request account closure by contacting StyleUp.</p>
        <p>
          Account closure does not remove obligations arising from previously
          confirmed appointments or applicable legal requirements.
        </p>
      </>
    ),
  },
  {
    id: "independent-professional-services",
    title: "Independent Professional Services",
    body: (
      <>
        <p>
          StyleUp facilitates connections between clients and independent beauty
          professionals.
        </p>
        <p>
          Professionals are responsible for the quality, safety, legality and
          delivery of their services.
        </p>
        <p>
          Results may vary based on individual characteristics, consultation,
          techniques and the professional&#39;s judgment.
        </p>
        <p>
          Concerns about service delivery, service outcomes or charges should
          generally be addressed directly with the relevant professional. Users
          may also contact StyleUp regarding platform-related concerns.
        </p>
      </>
    ),
  },
  {
    id: "platform-availability",
    title: "Platform Availability",
    body: (
      <>
        <p>
          We aim to provide a reliable and accessible experience. However,
          StyleUp may occasionally be unavailable due to maintenance, technical
          issues, updates or circumstances beyond our reasonable control.
        </p>
        <p>
          Features may be introduced, modified or discontinued as the platform
          evolves.
        </p>
      </>
    ),
  },
  {
    id: "disclaimer-and-limitation-of-liability",
    title: "Disclaimer and Limitation of Liability",
    body: (
      <>
        <p>
          To the extent permitted by applicable law, StyleUp is provided on an
          “as available” and “as is” basis.
        </p>
        <p>
          StyleUp does not guarantee uninterrupted availability, the accuracy of
          every user-generated listing or the outcome of services provided by
          independent professionals.
        </p>
        <p>
          To the extent permitted by law, StyleUp is not liable for indirect,
          incidental or consequential damages arising from the use of the
          platform.
        </p>
        <p>
          Nothing in these Terms excludes liability that cannot lawfully be
          excluded or limits any mandatory consumer protection rights.
        </p>
      </>
    ),
  },
  {
    id: "privacy",
    title: "Privacy",
    body: (
      <>
        <p>
          Your use of StyleUp is also subject to our{" "}
          <Link href="/privacy">Privacy Policy</Link>, which explains how
          personal information is collected, used and protected.
        </p>
      </>
    ),
  },
  {
    id: "changes-to-these-terms",
    title: "Changes to These Terms",
    body: (
      <>
        <p>
          We may update these Terms as StyleUp develops or as legal and
          operational requirements change.
        </p>
        <p>
          Updated Terms will be published on this page with a revised effective
          date. We will provide additional notice or request acceptance of
          material changes where appropriate or legally required.
        </p>
      </>
    ),
  },
  {
    id: "governing-law",
    title: "Governing Law",
    body: (
      <>
        <p>
          These Terms are governed by [Confirmed Governing Jurisdiction],
          subject to any mandatory legal protections applicable to users.
        </p>
      </>
    ),
  },
  {
    id: "contact-us",
    title: "Contact Us",
    body: (
      <>
        <p>
          For questions about these Terms, account concerns or platform support,
          please contact us.
        </p>
        <p>
          <strong>StyleUp</strong>
        </p>
        <p>
          Email: <a href={"mailto:" + SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>
        </p>
        <p>
          Website: <a href="https://styleup.company">https://styleup.company</a>
        </p>
      </>
    ),
  },
];
