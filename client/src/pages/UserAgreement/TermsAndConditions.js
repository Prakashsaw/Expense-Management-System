import React from "react";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import "./TermsAndConditions.css";

const TermsAndConditions = () => {
  return (
    <PublicOrAuthLayout>
      <div className="auth-page-wrapper">
        <div className="legal-content">
          <div className="legal-container">
            <div className="legal-document">
              <h1 className="legal-title">Terms and Conditions</h1>
              <p className="legal-last-updated">Last Updated: December 2026</p>
              <p
                className="legal-text"
                style={{
                  fontStyle: "italic",
                  color: "var(--text-secondary)",
                  marginBottom: "var(--spacing-lg)",
                }}
              >
                These Terms and Conditions reflect all current platform capabilities,
                including the Overview Dashboard, interactive Analytics, Custom Categories,
                Budget Management, Automated Bill Reminders, Group Expense Sharing &amp;
                Settlements, Advanced Search, and Google Sign-In.
              </p>

              <section className="legal-section">
                <h2 className="legal-heading">1. Acceptance of Terms</h2>
                <p className="legal-text">
                  By creating an account, accessing, or using the Expense Management System
                  (&ldquo;the Service&rdquo;), operated by Prakash &amp; Company Pvt Ltd, you
                  agree to be bound by these Terms and Conditions and our Privacy Policy. If
                  you do not agree with any part of these Terms, please do not use the Service.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">2. Description of Service</h2>
                <p className="legal-text">
                  The Expense Management System is a web-based personal and group financial
                  tracking platform that enables users to:
                </p>
                <ul className="legal-list">
                  <li>View a unified Overview Dashboard summarizing balance, cashflow, budgets, upcoming bills, and group activity</li>
                  <li>Add, edit, delete, sort, search, and categorize income and expense transactions</li>
                  <li>Perform multi-criteria Advanced Search and save custom filter presets locally in the browser</li>
                  <li>Create and manage custom income and expense categories with icons and colors</li>
                  <li>Set category budgets across flexible periods (Weekly, Monthly, Yearly, or Custom) with in-app threshold alerts and rollover options</li>
                  <li>Create one-time or recurring bill reminders with automated email notifications (7 days before, 1 day before, and on the due date)</li>
                  <li>Create shared Group Expense groups, invite registered users by email, split bills (equal or custom), approve expenses, and record settlement balances</li>
                  <li>Explore interactive analytics charts (trends, category donut charts, and savings rate metrics)</li>
                  <li>Export filtered transaction records to Excel (<code>.xlsx</code>) format</li>
                  <li>Manage profile details, secondary email verification, phone OTP verification, password updates, and light/dark theme preferences</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">3. Eligibility, Accounts &amp; Authentication</h2>
                <ul className="legal-list">
                  <li>You must be at least 18 years old to register and use the Service.</li>
                  <li>You may register using an email address and password (with email verification) or sign in via Google OAuth.</li>
                  <li>You must provide accurate, current, and complete registration details and keep your profile up to date.</li>
                  <li>You are responsible for safeguarding your login credentials, session tokens, OTP codes, and any device on which you remain signed in.</li>
                  <li>You are responsible for all activity occurring under your account and must notify us promptly of any suspected unauthorized access.</li>
                  <li>Administrator accounts require approval, a dedicated security key, and authenticated session tokens, and may only access authorized management features.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">4. Acceptable Use &amp; User Responsibilities</h2>
                <p className="legal-text">When using the Service, you agree that you will:</p>
                <ul className="legal-list">
                  <li>Use the Service strictly for lawful personal or shared expense tracking purposes</li>
                  <li>Enter accurate transaction amounts, dates, categories, budgets, bill due dates, and group split details</li>
                  <li>Never submit bank account passwords, UPI PINs, card CVVs, or other sensitive payment credentials in notes, descriptions, or references</li>
                  <li>Only invite individuals to Group Expense groups who consent to being added and notified via email</li>
                  <li>Not attempt to bypass authentication, probe or access other users&rsquo; data, or exploit Admin endpoints</li>
                  <li>Not upload or transmit malicious code, spam, abusive content, or automated scraping traffic</li>
                  <li>Not interfere with or disrupt the availability or integrity of the Service or its underlying infrastructure</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">5. No Financial Advice &amp; No Payment Processing</h2>
                <ul className="legal-list">
                  <li>The Service is strictly a <strong>record-keeping and visualization tool</strong>. It does not provide financial, investment, legal, or tax advice.</li>
                  <li>The Service does <strong>not</strong> connect to bank accounts, process real money transfers, collect payments, or hold user funds.</li>
                  <li>Any settlement recorded inside Group Expenses (including payment method labels such as UPI, Cash, or Bank Transfer) is a manual tracking record only. Actual payments occur independently outside the Service.</li>
                  <li>All budget percentages, savings rates, analytics charts, and alerts are calculated solely from the entries you record.</li>
                  <li>You should independently verify important financial figures, bills, and tax records.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">6. Group Expenses &amp; Shared Content</h2>
                <p className="legal-text">
                  If you create or participate in a Group Expense group, you acknowledge that:
                </p>
                <ul className="legal-list">
                  <li>Group members can see each other&rsquo;s display name, email address, group expenses, split amounts, and settlement statuses within that group.</li>
                  <li>Group owners/authorized members may add or remove members, configure split/approval settings, and approve or manage group expenses according to group permissions.</li>
                  <li>Inviting a registered user triggers an email invitation containing the group name and inviter details.</li>
                  <li>Prakash &amp; Company Pvt Ltd is not a party to any financial arrangement, debt, or dispute between group members and holds no liability for unpaid balances or split disagreements.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">7. Data Export, Local Storage &amp; Backups</h2>
                <ul className="legal-list">
                  <li>You can export your visible/filtered transactions to Excel (<code>.xlsx</code>) at any time.</li>
                  <li>You are responsible for maintaining periodic backups of your important records, including budgets, bill schedules, custom categories, and group settlements.</li>
                  <li>Certain preferences and shortcuts (such as theme selection, sidebar state, saved search filters, and search history) are stored locally in your browser&rsquo;s <code>localStorage</code> and may be cleared if you clear browser data or switch devices.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">8. Automated Features &amp; Service Availability</h2>
                <ul className="legal-list">
                  <li>We aim for reliable uptime but do not guarantee uninterrupted, error-free, or permanently available service. Maintenance, updates, or third-party outages may cause temporary downtime.</li>
                  <li>Automated bill reminder emails are dispatched on a scheduled basis via third-party email providers; delivery is not guaranteed due to spam filters, provider limits, network issues, or incorrect email addresses.</li>
                  <li>Budget alerts are displayed in-app based on recorded transactions and are not a substitute for monitoring your real-world bank balances or bills.</li>
                  <li>We are not liable for missed payments, late fees, penalties, or damages resulting from undelivered emails or delayed notifications.</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">9. Suspension &amp; Account Deletion</h2>
                <p className="legal-text">
                  We reserve the right to suspend or terminate accounts that violate these Terms,
                  abuse the Service, pose security risks, or remain inactive for an extended
                  period (with reasonable notice where practicable).
                </p>
                <p className="legal-text">
                  To request permanent deletion of your account and associated records, please
                  contact us using the details in Section 12 from your registered email address.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">10. Intellectual Property</h2>
                <p className="legal-text">
                  The Service, its source code, design, brand assets, and original features are
                  owned by Prakash &amp; Company Pvt Ltd and protected by applicable copyright,
                  trademark, and intellectual property laws. You retain ownership of the personal
                  financial records you enter into your account.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">11. Limitation of Liability &amp; Disclaimer</h2>
                <p className="legal-text">
                  The Service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
                  basis without warranties of any kind. To the maximum extent permitted by law,
                  Prakash &amp; Company Pvt Ltd, its directors, employees, and agents shall not be
                  liable for any indirect, incidental, special, consequential, or punitive damages,
                  including loss of data, profits, missed payments, late fees, or disputes between
                  group members arising from your use of the Service.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">12. Contact Information</h2>
                <p className="legal-text">
                  For questions about these Terms, account deletion requests, or security reports,
                  please reach out via the Contact Us page or:
                </p>
                <ul className="legal-list">
                  <li>Email: prakash8873saw@gmail.com</li>
                  <li>Email: info.prakash.company@gmail.com</li>
                  <li>Phone: +91 8873323323</li>
                  <li>Address: Prakash &amp; Company Pvt. Ltd, BCIT Park, Bangalore, Karnataka, India 560064</li>
                </ul>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">13. Changes to Terms</h2>
                <p className="legal-text">
                  We may update these Terms periodically to reflect new features, legal
                  requirements, or operational changes. Any updates will be posted on this page
                  with a revised &ldquo;Last Updated&rdquo; date. Continued use of the Service
                  after changes take effect constitutes acceptance of the updated Terms.
                </p>
              </section>

              <section className="legal-section">
                <h2 className="legal-heading">14. Governing Law &amp; Entire Agreement</h2>
                <p className="legal-text">
                  These Terms are governed by the laws of India, and any disputes arising under
                  them shall be subject to the exclusive jurisdiction of the courts in Bangalore,
                  Karnataka, India. Together with our Privacy Policy, these Terms represent the
                  entire agreement between you and Prakash &amp; Company Pvt Ltd regarding use
                  of the Service.
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </PublicOrAuthLayout>
  );
};

export default TermsAndConditions;
