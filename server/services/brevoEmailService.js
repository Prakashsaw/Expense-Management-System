const SibApiV3Sdk = require('@getbrevo/brevo');

/**
 * Global Mailer Wrapper for Brevo API
 * @param {Object} options - { to, subject, html, replyTo, headers }
 */
const sendMailThroughBrevo = async ({ to, subject, html, replyTo = null, headers = null }) => {
  // 1. Instantiate the API class directly
  const apiInstance = new SibApiV3Sdk.TransactionalEmailsApi();

  // 2. Set the API key using the 'setApiKey' method
  // Note: TransactionalEmailsApiApiKeys.apiKey is the standard way to reference the key type
  apiInstance.setApiKey(
    SibApiV3Sdk.TransactionalEmailsApiApiKeys.apiKey,
    process.env.BREVO_COMMON_API_KEY
  );

  // 3. Create the email object
  let sendSmtpEmail = new SibApiV3Sdk.SendSmtpEmail();

  sendSmtpEmail.subject = subject;
  sendSmtpEmail.to = [{ email: to }];
  sendSmtpEmail.htmlContent = html;

  // Use the verified sender Gmail address from your .env
  sendSmtpEmail.sender = { 
    name: "Expense Management System", 
    email: process.env.EMAIL_FROM 
  };

  if (replyTo) {
    sendSmtpEmail.replyTo =
      typeof replyTo === "string" ? { email: replyTo } : replyTo;
  }

  if (headers && typeof headers === "object" && Object.keys(headers).length > 0) {
    sendSmtpEmail.headers = headers;
  }

  try {
    // 4. Send the email
    const data = await apiInstance.sendTransacEmail(sendSmtpEmail);
    // The SDK returns the response inside the 'body' property
    console.log('Email sent successfully. ID:', data.body.messageId); 
    
    return data.body; // Return the body so controllers have access to the ID
  } catch (error) {
    // Brevo API errors are often returned in error.response.body
    console.error('Brevo API Error:', error.response ? error.response.body : error.message);
    throw error;
  }
};

module.exports = sendMailThroughBrevo;