import { ActionLink } from "@/components/ui/action";

import styles from "./legal-page.module.css";

const PRIVACY_EMAIL = "styleuptech@gmail.com";

export const POLICY_INTRODUCTION = (
  <>
    <p>
      At StyleUp, we believe beauty is personal, and your privacy should be
      protected. This Privacy Policy explains how we collect, use, store and
      share your personal information when you access or use our platform.
    </p>
    <p>
      In this Privacy Policy, “StyleUp,” “we,” “us,” and “our” refer to the
      operator of the StyleUp platform.
    </p>
  </>
);

export const POLICY_SECTIONS = [
  {
    id: "about-styleup",
    title: "About StyleUp",
    body: (
      <>
        <p>
          StyleUp is a connected beauty ecosystem designed to bring clients and
          beauty professionals together through discovery, inspiration,
          professional profiles and appointment booking.
        </p>
        <p>
          Our platform includes GlowID, GlowFeed, Beauty Worlds, professional
          discovery and other connected beauty experiences.
        </p>
      </>
    ),
  },
  {
    id: "information-we-collect",
    title: "Information We Collect",
    body: (
      <>
        <h3>Account Information</h3>
        <p>When you create a StyleUp account, we may collect:</p>
        <ul>
          <li>Your name and email address.</li>
          <li>Your unique GlowID.</li>
          <li>Authentication credentials.</li>
          <li>Your account type.</li>
          <li>Your profile photograph.</li>
          <li>Your selected Beauty Worlds and preferences.</li>
        </ul>
        <h3>Professional Information</h3>
        <p>If you register as a beauty professional, we may collect:</p>
        <ul>
          <li>Professional and business information.</li>
          <li>Services, pricing and appointment durations.</li>
          <li>Portfolio images and published Looks.</li>
          <li>Working hours and availability.</li>
          <li>Business locations and service areas.</li>
          <li>Appointment records.</li>
        </ul>
        <h3>Booking Information</h3>
        <p>When you request or manage an appointment, we may collect:</p>
        <ul>
          <li>Selected services.</li>
          <li>Appointment dates, times and locations.</li>
          <li>Booking status and history.</li>
          <li>
            Reference images and uploaded content associated with an
            appointment.
          </li>
          <li>Service addresses when booking a travelling professional.</li>
        </ul>
        <h3>Location Information</h3>
        <p>
          We may collect location information that you provide or choose to
          share to help you discover relevant professionals and services.
        </p>
        <p>
          Private location information, including client service addresses, is
          used for relevant platform and booking purposes and is not displayed
          in public discovery results.
        </p>
        <h3>Technical Information</h3>
        <p>
          When you use StyleUp, we may automatically collect information such
          as:
        </p>
        <ul>
          <li>IP address.</li>
          <li>Browser and device information.</li>
          <li>Session information.</li>
          <li>Website usage and interaction data.</li>
          <li>Security and error logs.</li>
        </ul>
        <h3>Communications and Waitlists</h3>
        <p>
          We may collect information you provide when contacting us, submitting
          feedback or registering interest in a Beauty World or upcoming
          service.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use-your-information",
    title: "How We Use Your Information",
    body: (
      <>
        <p>We use your information to:</p>
        <ul>
          <li>Create, authenticate and manage your account.</li>
          <li>Provide your GlowID and profile experience.</li>
          <li>Connect clients with beauty professionals.</li>
          <li>Display relevant content through GlowFeed and Explore.</li>
          <li>Facilitate and manage appointment bookings.</li>
          <li>Provide location-based discovery.</li>
          <li>
            Maintain booking availability and prevent scheduling conflicts.
          </li>
          <li>Manage portfolios and uploaded content.</li>
          <li>Respond to support requests.</li>
          <li>Manage Beauty World waitlists.</li>
          <li>Improve platform functionality and performance.</li>
          <li>Prevent fraud, misuse and unauthorized access.</li>
          <li>Comply with applicable legal obligations.</li>
        </ul>
      </>
    ),
  },
  {
    id: "profile-visibility-and-glowid",
    title: "Profile Visibility and GlowID",
    body: (
      <>
        <p>Your GlowID is your unique identity within the StyleUp ecosystem.</p>
        <p>
          Depending on your account type and the platform&#39;s available
          features, certain profile information may be publicly accessible and
          shareable.
        </p>
        <p>
          Professional profiles may display names, GlowIDs, portfolios,
          services, pricing, public business locations and availability.
        </p>
        <p>
          Private account information, authentication credentials, personal
          booking records and private service addresses are not intended for
          public display.
        </p>
      </>
    ),
  },
  {
    id: "glowfeed-and-uploaded-content",
    title: "GlowFeed and Uploaded Content",
    body: (
      <>
        <p>
          Beauty professionals may publish photographs, Looks and portfolio
          content on StyleUp.
        </p>
        <p>
          Publicly published content may be viewed and shared by other users and
          visitors.
        </p>
        <p>
          Reference images provided privately during the booking process are
          used to communicate your requested Look or service to the relevant
          professional and are not automatically published to GlowFeed.
        </p>
        <p>
          Users are responsible for ensuring that they have the necessary rights
          and permissions to upload photographs or content featuring other
          individuals.
        </p>
      </>
    ),
  },
  {
    id: "how-we-share-information",
    title: "How We Share Information",
    body: (
      <>
        <p>We may share relevant information with:</p>
        <p>
          <strong>Clients and professionals:</strong> Information necessary to
          discover professionals, arrange appointments and deliver requested
          services.
        </p>
        <p>
          <strong>Technology service providers:</strong> Providers that assist
          with website hosting, databases, authentication, image storage,
          security and other platform operations.
        </p>
        <p>
          <strong>Legal authorities:</strong> Where disclosure is required by
          applicable law or necessary to protect the rights, safety or security
          of our users and platform.
        </p>
        <p>
          <strong>Business successors:</strong> In connection with a merger,
          acquisition, restructuring or transfer of business assets, subject to
          applicable privacy requirements.
        </p>
        <p>
          Independent professionals who receive information through a booking
          are responsible for handling that information appropriately.
        </p>
      </>
    ),
  },
  {
    id: "cookies-and-similar-technologies",
    title: "Cookies and Similar Technologies",
    body: (
      <>
        <p>
          StyleUp uses cookies and similar technologies to maintain secure
          sessions, remember preferences and support essential website
          functionality.
        </p>
        <p>
          You may manage cookies through your browser settings. Disabling
          essential cookies may affect your ability to sign in or use certain
          platform features.
        </p>
        <p>
          Where additional analytics or advertising technologies are used, we
          will provide appropriate information and choices as required by
          applicable law.
        </p>
      </>
    ),
  },
  {
    id: "data-security",
    title: "Data Security",
    body: (
      <>
        <p>
          We use administrative and technical safeguards designed to protect
          personal information against unauthorized access, misuse, alteration
          and disclosure.
        </p>
        <p>
          However, no online platform or method of electronic storage can
          guarantee absolute security.
        </p>
      </>
    ),
  },
  {
    id: "data-retention",
    title: "Data Retention",
    body: (
      <>
        <p>
          We retain personal information for as long as reasonably necessary to
          provide our services, maintain relevant records, resolve disputes,
          protect platform security and comply with applicable legal
          obligations.
        </p>
        <p>
          Certain information may be retained after account closure where
          legally required or reasonably necessary for legitimate operational
          purposes.
        </p>
      </>
    ),
  },
  {
    id: "your-privacy-rights",
    title: "Your Privacy Rights",
    body: (
      <>
        <p>Depending on applicable law, you may have the right to:</p>
        <ul>
          <li>Request access to your personal information.</li>
          <li>Request correction of inaccurate information.</li>
          <li>Request deletion of your personal information.</li>
          <li>Withdraw consent where processing is based on consent.</li>
          <li>Exercise other applicable privacy rights.</li>
        </ul>
        <p>
          To submit a privacy-related request, contact us at{" "}
          <a href={"mailto:" + PRIVACY_EMAIL}>{PRIVACY_EMAIL}</a>. We may need
          to verify your identity before processing your request.
        </p>
      </>
    ),
  },
  {
    id: "childrens-privacy",
    title: "Children's Privacy",
    body: (
      <>
        <p>StyleUp is intended for individuals aged 18 and older.</p>
        <p>
          We do not knowingly collect personal information directly from
          children under the age of 13. If we become aware that such information
          has been collected improperly, we will take appropriate steps to
          remove it.
        </p>
      </>
    ),
  },
  {
    id: "third-party-services",
    title: "Third-Party Services",
    body: (
      <>
        <p>
          StyleUp may contain links to external websites, professional websites
          and third-party services.
        </p>
        <p>
          We are not responsible for the privacy practices of independent third
          parties. We encourage users to review their privacy policies before
          providing personal information.
        </p>
      </>
    ),
  },
  {
    id: "changes-to-this-privacy-policy",
    title: "Changes to This Privacy Policy",
    body: (
      <>
        <p>
          We may update this Privacy Policy as StyleUp evolves or as legal and
          operational requirements change.
        </p>
        <p>
          Updated versions will be published on this page with a revised
          effective date. Where required, we will provide additional notice of
          material changes.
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
          If you have questions, concerns or requests regarding your privacy,
          please contact us.
        </p>
        <p>
          <strong>StyleUp</strong>
        </p>
        <p>
          Email: <a href={"mailto:" + PRIVACY_EMAIL}>{PRIVACY_EMAIL}</a>
        </p>
        <p>
          Website: <a href="https://styleup.company">https://styleup.company</a>
        </p>
        <ActionLink
          href="/contact"
          variant="ink"
          className={styles.contactAction}
        >
          Contact Us
        </ActionLink>
      </>
    ),
  },
];
