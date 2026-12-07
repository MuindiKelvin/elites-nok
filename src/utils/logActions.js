// Every event that can appear in System logs. Pure data (no Firebase), so it is shared by the logger, the
// System logs page and the tests. IMPORTANT: the action and category names must also be listed in the
// `systemLogs` rule in firestore.rules (`npm test` fails if they drift apart).

export const LOG_CATEGORIES = {
  auth: 'Sign-in & accounts',
  record: 'Member records',
  signature: 'Signatures',
  export: 'Downloads & exports',
  admin: 'Admin actions',
  logs: 'System logs',
};

export const LOG_ACTIONS = {
  // sign-in & accounts
  account_created: { category: 'auth', label: 'Account created', icon: 'bi-person-plus', variant: 'success' },
  sign_in: { category: 'auth', label: 'Signed in', icon: 'bi-box-arrow-in-right', variant: 'primary' },
  sign_out: { category: 'auth', label: 'Signed out', icon: 'bi-box-arrow-right', variant: 'secondary' },
  idle_signout: { category: 'auth', label: 'Signed out (idle)', icon: 'bi-hourglass-bottom', variant: 'secondary' },

  // member records (done by the member)
  record_create: { category: 'record', label: 'Record registered', icon: 'bi-file-earmark-plus', variant: 'success' },
  record_reregister: { category: 'record', label: 'Record re-registered', icon: 'bi-arrow-repeat', variant: 'success' },
  record_edit: { category: 'record', label: 'Record edited', icon: 'bi-pencil-square', variant: 'info' },
  record_delete: { category: 'record', label: 'Record deleted', icon: 'bi-trash', variant: 'danger' },

  // signatures & downloads (member)
  signature_save: { category: 'signature', label: 'Signature saved', icon: 'bi-pen', variant: 'info' },
  signature_remove: { category: 'signature', label: 'Signature removed', icon: 'bi-eraser', variant: 'warning' },
  pdf_download: { category: 'export', label: 'Own PDF downloaded', icon: 'bi-file-earmark-pdf', variant: 'secondary' },

  // admin actions (rules only accept these from admins)
  admin_record_edit: { category: 'admin', label: 'Admin edited a record', icon: 'bi-pencil-square', variant: 'dark' },
  admin_grant_edit: { category: 'admin', label: 'Extra edit granted', icon: 'bi-plus-circle', variant: 'dark' },
  admin_grant_delete: { category: 'admin', label: 'Extra deletion granted', icon: 'bi-plus-circle', variant: 'dark' },
  admin_record_delete: { category: 'admin', label: 'Record deleted by admin', icon: 'bi-file-earmark-x', variant: 'danger' },
  admin_user_suspend: { category: 'admin', label: 'User suspended', icon: 'bi-slash-circle', variant: 'warning' },
  admin_user_reactivate: { category: 'admin', label: 'User reactivated', icon: 'bi-play-circle', variant: 'success' },
  admin_user_remove: { category: 'admin', label: 'User removed', icon: 'bi-person-x', variant: 'danger' },
  admin_secretary_signature_save: { category: 'admin', label: 'Secretary signature saved', icon: 'bi-patch-check', variant: 'dark' },
  admin_secretary_signature_remove: { category: 'admin', label: 'Secretary signature removed', icon: 'bi-eraser', variant: 'warning' },
  admin_pdf_download: { category: 'export', label: 'Member PDF downloaded (admin)', icon: 'bi-file-earmark-pdf', variant: 'dark' },
  admin_export_all_pdf: { category: 'export', label: 'All-records PDF downloaded', icon: 'bi-file-earmark-pdf', variant: 'dark' },
  admin_export_users_csv: { category: 'export', label: 'Users CSV exported', icon: 'bi-filetype-csv', variant: 'dark' },

  // the log viewers themselves (rules only accept these from the two log viewers)
  logs_export: { category: 'logs', label: 'System logs exported', icon: 'bi-filetype-csv', variant: 'dark' },
};

export const logActionMeta = (action) =>
  LOG_ACTIONS[action] || { category: 'auth', label: action || 'Unknown', icon: 'bi-question-circle', variant: 'secondary' };
