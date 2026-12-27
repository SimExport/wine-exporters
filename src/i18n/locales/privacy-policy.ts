export const privacyPolicyFr = {
  title: 'Politique de confidentialité de WineExporters',
  description: 'Données de compte, connexion facultative d’une messagerie et historique CRM de WineExporters.',
  date: '27 décembre 2026',
  sections: [
    {
      title: 'Données WineExporters',
      paragraphs: ['L’adresse e-mail du compte, le profil du domaine, les documents, les campagnes et les données CRM sont utilisés pour faire fonctionner ces fonctionnalités.'],
    },
    {
      title: 'Connexion Google facultative',
      paragraphs: ['La connexion Google est facultative. Elle permet d’envoyer des emails individuels depuis le CRM ou une recommandation hebdomadaire.'],
      bullets: [
        'L’identifiant OpenID et l’adresse e-mail identifient l’expéditeur.',
        'La portée gmail.send est utilisée uniquement lors d’une action individuelle explicite depuis le CRM ou une recommandation hebdomadaire.',
        'Aucune lecture de la boîte de réception et aucune synchronisation des messages entrants.',
      ],
    },
    {
      title: 'Connexion Microsoft facultative',
      paragraphs: ['Lorsqu’elle est proposée, vous pouvez connecter un compte Outlook.com ou Microsoft 365. L’autorisation peut être révoquée depuis votre compte Microsoft.'],
      bullets: [
        'La connexion OpenID et l’autorisation User.Read servent à identifier la boîte d’envoi.',
        'L’autorisation offline_access maintient la connexion.',
        'L’autorisation déléguée Mail.Send sert à envoyer vos emails individuels. Aucune autre autorisation d’accès à vos messages n’est demandée.',
      ],
    },
    {
      title: 'Connexion SMTP facultative',
      paragraphs: ['Lorsqu’elle est proposée, vous pouvez connecter votre messagerie avec une adresse e-mail et un mot de passe d’application. Ce mot de passe est stocké chiffré côté serveur jusqu’à la déconnexion et utilisé, via une connexion TLS, avec le fournisseur que vous avez choisi.'],
    },
    {
      title: 'Envoi et historique CRM',
      paragraphs: ['Une seule messagerie est active à la fois. Le backend Supabase traite et stocke les informations de connexion, y compris, pour Google et Microsoft, le jeton de rafraîchissement chiffré tant que la connexion est active, et utilise côté serveur un jeton d’accès de courte durée.'],
      bullets: [
        'Le message, l’expéditeur, le destinataire et les documents sélectionnés sont transmis au fournisseur choisi (Google, Microsoft ou votre fournisseur SMTP) pour la livraison au destinataire.',
        'Le statut d’envoi, l’objet, le corps, le destinataire, les références des documents, l’identifiant du message et les horodatages sont conservés pour l’historique CRM.',
        'L’acceptation d’un message par le serveur d’envoi ne confirme pas sa réception.',
        'Aucune synchronisation ni importation de votre boîte de réception à ce jour.',
      ],
    },
    {
      title: 'Déconnexion de la messagerie',
      paragraphs: [
        'La déconnexion dans les paramètres supprime le jeton de rafraîchissement ou le mot de passe SMTP stocké. Elle ne supprime pas les notes ou l’historique CRM existants ni les emails envoyés.',
        'Pour Google, la déconnexion demande aussi la révocation à Google. L’autorisation Microsoft est révocable depuis votre compte Microsoft.',
      ],
    },
  ],
  analyticsTitle: 'Statistiques de Lovable',
  analyticsBody: 'Les statistiques de Lovable n’utilisent aucun cookie, ne stockent rien sur votre appareil, ne conservent pas les adresses IP et ne vous identifient pas.',
  analyticsRecords: 'Elles enregistrent les pages visitées, la provenance des visiteurs, le pays, le navigateur, le système d’exploitation et le type d’appareil, la durée de visite, la vitesse de chargement, les erreurs et les clics.',
  analyticsClicks: 'Les clics et autres actions sont enregistrés pour chaque visiteur, sauf si votre navigateur envoie un signal Global Privacy Control.',
  analyticsBasic: 'Nous comptons des statistiques de visite de base pour chaque visiteur : pages visitées, temps passé sur la page, vitesse de chargement et erreurs. Cela n’utilise aucun cookie et ne vous identifie pas.',
  analyticsRetention: 'Les données détaillées sont conservées 90 jours et les résumés quotidiens pendant un an.',
  lovablePrivacyPrefix: 'Lovable collecte ces données pour nous. La ',
  lovablePrivacyLink: 'politique de confidentialité de Lovable',
  lovablePrivacySuffix: ' explique comment elle les traite.',
  hostingTitle: 'Cookie d’hébergement',
  hostingBody: 'Notre hébergeur dépose un cookie strictement nécessaire. Il garantit que chaque page chargée provient de la même version du site. Il ne contient aucune information sur vous et expire dans un délai maximal de 7 jours.',
  permissionsTitle: 'Autorisations du compte Google',
  permissionsBody: 'Vous pouvez gérer les autorisations depuis votre compte Google :',
  permissionsLink: 'Autorisations du compte Google',
  contactTitle: 'Accès, correction ou suppression',
  contactBody: 'Pour les demandes d’accès, de correction ou de suppression, contactez :',
  contactLink: 'Simon Lemonnier — simon@exportvins.fr',
};

export const privacyPolicyEn = {
  title: 'WineExporters Privacy Policy',
  description: 'WineExporters account data, optional mailbox connection and CRM history.',
  date: 'December 27, 2026',
  sections: [
    {
      title: 'WineExporters data',
      paragraphs: ['Your account email, winery profile, documents, campaigns and CRM data are used to operate those features.'],
    },
    {
      title: 'Optional Google connection',
      paragraphs: ['The Google connection is optional. It allows individual emails to be sent from the CRM or a weekly recommendation.'],
      bullets: [
        'The OpenID ID and email address identify the sender.',
        'The gmail.send scope is used solely on an explicit individual action from the CRM or a weekly recommendation.',
        'No mailbox reading and no inbound message synchronization.',
      ],
    },
    {
      title: 'Optional Microsoft connection',
      paragraphs: ['When offered, you can connect an Outlook.com or Microsoft 365 account. The permission can be revoked from your Microsoft account.'],
      bullets: [
        'OpenID sign-in and the User.Read permission identify the sending mailbox.',
        'The offline_access permission keeps the connection active.',
        'The delegated Mail.Send permission is used to send your individual emails. No other permission to access your messages is requested.',
      ],
    },
    {
      title: 'Optional SMTP connection',
      paragraphs: ['When offered, you can connect your mailbox with an email address and an application password. This password is stored encrypted server side until you disconnect and is used, over a TLS connection, with the provider you selected.'],
    },
    {
      title: 'Sending and CRM history',
      paragraphs: ['Only one mailbox is active at a time. The Supabase backend processes and stores connection information, including, for Google and Microsoft, the encrypted refresh token while connected, and uses a short-lived access token server side.'],
      bullets: [
        'The message, sender, recipient and selected documents are transmitted to the chosen provider (Google, Microsoft or your SMTP provider) for delivery to the recipient.',
        'Sending status, subject, body, recipient, document references, message identifier and timestamps are stored for CRM history.',
        'A sending server accepting a message does not confirm delivery.',
        'No inbox synchronization or import at this time.',
      ],
    },
    {
      title: 'Disconnecting your mailbox',
      paragraphs: [
        'Disconnecting in Settings removes the stored refresh token or SMTP password. It does not remove existing CRM notes or history, or sent mail.',
        'For Google, disconnecting also requests Google revocation. The Microsoft permission can be revoked from your Microsoft account.',
      ],
    },
  ],
  analyticsTitle: 'Lovable analytics',
  analyticsBody: 'Lovable analytics uses no cookies, stores nothing on your device, does not keep IP addresses and does not identify you.',
  analyticsRecords: 'It records pages visited, where visitors came from, country, browser, operating system and device type, time spent, page speed, errors and clicks.',
  analyticsClicks: 'We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal.',
  analyticsBasic: 'We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and does not identify you.',
  analyticsRetention: 'Detailed data is kept for 90 days and daily summaries for a year.',
  lovablePrivacyPrefix: 'Lovable collects this data for us. ',
  lovablePrivacyLink: "Lovable's privacy policy",
  lovablePrivacySuffix: ' explains how it handles it.',
  hostingTitle: 'Hosting cookie',
  hostingBody: 'Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.',
  permissionsTitle: 'Google account permissions',
  permissionsBody: 'You can manage permissions from your Google account:',
  permissionsLink: 'Google account permissions',
  contactTitle: 'Access, correction or deletion',
  contactBody: 'For access, correction or deletion requests, contact:',
  contactLink: 'Simon Lemonnier — simon@exportvins.fr',
};
