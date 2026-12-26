import React from "react";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import "./PrivacyAndPolicy.css";

const PrivacyAndPolicy = () => {
  return (
    <PublicOrAuthLayout>
      <div className="auth-page-wrapper">
        <div className="legal-content">
          <div className="legal-container">
            <div className="legal-document">
              <h1 className="legal-title">Privacy Policy</h1>
              <p className="legal-last-updated">Last Updated: December 2026</p>
              <p
                className="legal-text"
                style={{
                  fontStyle: "italic",
                  color: "var(--text-secondary)",
                  marginBottom: "var(--spacing-lg)",
                }}
              >
                This Privacy Policy explains what information the Expense Management System
                collects, how it is protected, when it is shared (including inside Group Expense
                groups and with third-party email/SMS/OAuth providers), and your rights under
                applicable Indian data protection laws including the Digital Personal Data
                Protection Act, 2023 (DPDP Act).
              </p>

              <section className="legal-section">
                <h2 className="legal-heading">1. Introduction</h2>
                <p className="legal-text">
                  Prakash &amp; Company Pvt Ltd (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or
                  &ldquo;us&rdquo;) operates the Expense Management System (&ldquo;the
                  Service&rdquo;). We are committed to protecting your privacy and handling your
                  personal and financial tracking data transparently and securely.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">2. Information We Collect</h2>

                <h3 className="legal-subheading">2.1 Account &amp; Profile Information</h3>
                <ul className="legal-list">
                  <li>Full name and primary email address (and email verification status)</li>
                  <li>Encrypted password hash (for email/password accounts only; never stored in plain text)</li>
                  <li>Google account identifier (<code>googleId</code>) if you choose Sign in with Google</li>
                  <li>Optional profile details: phone number (with verification status), secondary email (with verification status), address, birth date, gender, and favourite sport</li>
                  <li>Session authentication tokens (JWT access &amp; refresh tokens) and temporary OTP records used for email/phone verification</li>
                </ul>

                <h3 className="legal-subheading">2.2 Financial Tracking Data (User-Entered Only)</h3>
                <p className="legal-text">
                  We do <strong>not</strong> access your bank accounts, UPI PINs, or payment card
                  details. We store only what you choose to enter:
                </p>
                <ul className="legal-list">
                  <li>Income and expense transactions (amount, type, category, date, reference, and description)</li>
                  <li>Custom categories (name, type, icon, and color)</li>
                  <li>Budget configurations (category, limit amount, period, start/end dates, alert threshold, rollover flag, and notes)</li>
                  <li>Bill reminders (bill name, amount, due date, frequency, category, payment status, reminder delivery flags, and notes)</li>
                </ul>

                <h3 className="legal-subheading">2.3 Group Expense &amp; Settlement Data</h3>
                <p className="legal-text">
                  When you create or join a shared expense group, we collect and store:
                </p>
                <ul className="legal-list">
                  <li>Group name, description, group type, currency, default split method, and approval settings</li>
                  <li>Group member entries (user ID, display name, email address, role, and join date)</li>
                  <li>Shared expense details, payer details, split allocations, and approval statuses</li>
                  <li>Settlement records (from/to member, amount, optional payment method label, notes, and completion status)</li>
                </ul>

                <h3 className="legal-subheading">2.4 Support &amp; Technical Data</h3>
                <ul className="legal-list">
                  <li>Messages submitted through the Contact Us form (name, email, and message content)</li>
                  <li>Standard server logs (IP address, request route, timestamp, and browser/device information) used for security, debugging, and uptime monitoring</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">3. How We Use Your Information</h2>
                <ul className="legal-list">
                  <li>To authenticate your account and maintain active sessions securely (including silent token refresh)</li>
                  <li>To power your Dashboard, Transactions, Analytics charts, Custom Categories, Budgets, and Bill Reminders</li>
                  <li>To display in-app budget threshold alerts based on your recorded spending</li>
                  <li>To enable Group Expense collaboration, calculate balances, and send group invitation emails</li>
                  <li>To send verification links, password reset emails, OTP codes, and scheduled bill reminder emails (7 days before, 1 day before, and on the due date)</li>
                  <li>To respond to Contact Us inquiries and provide technical support</li>
                  <li>To monitor platform reliability, prevent abuse, and fix technical issues</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">4. Visibility Inside Groups &amp; Admin Access</h2>
                <ul className="legal-list">
                  <li>
                    <strong>Group Members:</strong> When you join a Group Expense group, your
                    name, email address, group expenses, splits, and settlement statuses are
                    visible to other members of that same group.
                  </li>
                  <li>
                    <strong>Platform Administrators:</strong> Authorized administrators (protected
                    by approved admin keys and signed JWT sessions) may view basic account
                    metadata (name, email, verification status, registration method, optional
                    profile fields, and aggregate income/expense/turnover totals) for support and
                    platform monitoring. Administrators cannot view your password or Google OAuth
                    credentials.
                  </li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">5. Data Security</h2>
                <ul className="legal-list">
                  <li>Passwords are hashed using Bcrypt before storage</li>
                  <li>User and Administrator API endpoints are protected with signed JWT tokens (with refresh token rotation/validation for users)</li>
                  <li>Backend CORS rules restrict browser access to approved origins</li>
                  <li>Data transmitted in production is encrypted over HTTPS/TLS</li>
                  <li>Sensitive API credentials and database connection strings are managed via server environment variables</li>
                </ul>
                <p className="legal-text">
                  No internet transmission or storage system can be guaranteed 100% secure. You
                  should avoid entering sensitive credentials (such as bank passwords or PINs) in
                  transaction notes, and report any suspected security issue to us immediately.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">6. Third-Party Services &amp; Sub-Processors</h2>
                <p className="legal-text">
                  We share only the minimum data required with trusted infrastructure and
                  communication providers:
                </p>
                <ul className="legal-list">
                  <li><strong>Google OAuth:</strong> Used only when you choose to sign in with Google. Subject to Google&rsquo;s Privacy Policy.</li>
                  <li><strong>Email Delivery (Brevo / Resend / Nodemailer):</strong> Used to deliver account verification, password reset, group invitation, contact confirmation, and automated bill reminder emails.</li>
                  <li><strong>SMS OTP Delivery (Fast2SMS):</strong> Used only when you request phone number OTP verification.</li>
                  <li><strong>Cloud Hosting &amp; Database (e.g., MongoDB / Render / Netlify):</strong> Used to host the application, run scheduled reminders, and store account records securely.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">7. Browser Local Storage &amp; Cookies</h2>
                <p className="legal-text">
                  The Service primarily uses browser <code>localStorage</code> rather than
                  advertising or third-party tracking cookies to provide core functionality:
                </p>
                <ul className="legal-list">
                  <li><code>user</code> / <code>admin</code>: stores your active session profile and authentication tokens</li>
                  <li><code>theme</code>: remembers your Light or Dark mode preference</li>
                  <li><code>sidebarCollapsed</code>: remembers your desktop sidebar expanded/collapsed state</li>
                  <li><code>savedSearches</code> &amp; <code>searchHistory</code>: stores your custom transaction search presets and recent searches locally on your device</li>
                </ul>
                <p className="legal-text">
                  We do not sell your data or serve third-party behavioral advertisements.
                  Clearing your browser storage removes these local items and logs you out.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">8. Data Retention &amp; Deletion</h2>
                <p className="legal-text">
                  We retain your account profile, transactions, custom categories, budgets, bill
                  reminders, and group records for as long as your account remains active or as
                  needed to operate the Service. Note that deleting a category, budget, or bill
                  reminder may use soft-deletion flags internally before final purge.
                </p>
                <p className="legal-text">
                  When you request permanent account deletion via email, we will delete or
                  anonymize your personal data (except minimal records required for legal
                  compliance or integrity of shared group histories with other members).
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">9. Your Rights &amp; Choices (Including DPDP Act, 2023)</h2>
                <ul className="legal-list">
                  <li><strong>Access &amp; Export:</strong> View your data anytime and export transactions to Excel (<code>.xlsx</code>).</li>
                  <li><strong>Correction:</strong> Update your profile, phone number, secondary email, categories, budgets, bills, and transactions directly in the app.</li>
                  <li><strong>Notification Control:</strong> Modify, mark paid, or delete bill reminders to stop future scheduled reminder emails.</li>
                  <li><strong>Erasure &amp; Withdrawal of Consent:</strong> Request account and data deletion or withdraw consent by contacting us from your registered email address.</li>
                  <li><strong>Grievance Redressal:</strong> Contact our support/privacy team using the details in Section 12 for any privacy complaint or data request.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">10. Children&rsquo;s Privacy</h2>
                <p className="legal-text">
                  The Service is not intended for individuals under 18 years of age. We do not
                  knowingly collect personal information from minors. If you believe a minor has
                  created an account, please contact us so we can remove the data promptly.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">11. International Data Transfers &amp; Policy Updates</h2>
                <p className="legal-text">
                  Because our hosting, email, and database providers may operate servers outside
                  your state or country, your data may be processed internationally under
                  reasonable security safeguards. We may update this Privacy Policy periodically
                  and will revise the &ldquo;Last Updated&rdquo; date whenever changes are posted.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">12. Contact Us / Grievance Contact</h2>
                <p className="legal-text">
                  For privacy inquiries, data export/deletion requests, or grievance redressal,
                  please reach us via the Contact Us page or:
                </p>
                <ul className="legal-list">
                  <li>Email: prakash8873saw@gmail.com</li>
                  <li>Email: info.prakash.company@gmail.com</li>
                  <li>Phone: +91 8873323323</li>
                  <li>Address: Prakash &amp; Company Pvt. Ltd, BCIT Park, Bangalore, Karnataka, India 560064</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">13. Consent</h2>
                <p className="legal-text">
                  By using the Service, you acknowledge that you have read and understood this
                  Privacy Policy and consent to the collection, use, and sharing of information
                  as described above.
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </PublicOrAuthLayout>
  );
};

export default PrivacyAndPolicy;
