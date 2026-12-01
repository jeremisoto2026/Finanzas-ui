const KNOWN_BANK_APPS = Object.freeze({
  'com.bbva.bbvacontigo': { sourceApp: 'bbva', name: 'BBVA', type: 'Banco', accountType: 'bank' },
  'com.revolut.revolut': { sourceApp: 'revolut', name: 'Revolut', type: 'Banco y pagos', accountType: 'bank' },
  'es.lacaixa.mobile.android.newwapicon': { name: 'CaixaBank', type: 'Banco', accountType: 'bank' },
  'com.santander.app': { name: 'Santander', type: 'Banco', accountType: 'bank' },
  'com.bankinter.launcher': { name: 'Bankinter', type: 'Banco', accountType: 'bank' },
  'es.ingdirect.android': { name: 'ING', type: 'Banco', accountType: 'bank' },
  'de.number26.android': { name: 'N26', type: 'Banco', accountType: 'bank' },
  'com.paypal.android.p2pmobile': { name: 'PayPal', type: 'Pagos', accountType: 'digital_wallet' },
  'com.transferwise.android': { name: 'Wise', type: 'Pagos', accountType: 'digital_wallet' },
});

const normalize = (value) => String(value || '')
  .normalize('NFKC')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es-ES');

export function getBankAppDescriptor(app) {
  const packageName = String(app?.packageName || '').trim().toLowerCase();
  if (!packageName) return null;

  const known = KNOWN_BANK_APPS[packageName];
  if (known) {
    return {
      packageName,
      sourceApp: known.sourceApp || `android:${packageName}`,
      sourceLabel: known.name,
      type: known.type,
      accountType: known.accountType,
    };
  }

  const label = String(app?.label || '').trim();
  const financialLabel = /\b(banco|banca|bank|banking|caja|caixabank|santander|sabadell|bankinter|bbva|revolut|ing|openbank|n26|wise|bunq|abanca|unicaja|ibercaja|kutxabank|cajamar|imagin|evo|myinvestor|pibank|paypal|trade republic)\b/i.test(label);
  if (!financialLabel && !app?.manuallyAuthorized) return null;

  const resolvedLabel = label || packageName.split('.').slice(-2).join('.');
  const isWallet = /paypal|wise|wallet|monedero|pagos/i.test(resolvedLabel);
  return {
    packageName,
    sourceApp: `android:${packageName}`,
    sourceLabel: resolvedLabel,
    type: isWallet ? 'Pagos' : 'Banco',
    accountType: isWallet ? 'digital_wallet' : 'bank',
  };
}

function accountForMapping(accounts, mappings, sourceApp) {
  const mapping = mappings.find((item) => item.source_app === sourceApp && item.account_id);
  return mapping ? accounts.find((account) => account.id === mapping.account_id) || null : null;
}

function uniqueAccountMatch(accounts, field, label, assignedIds) {
  const target = normalize(label);
  if (!target) return null;
  const matches = accounts.filter((account) =>
    !assignedIds.has(account.id) && normalize(account[field]) === target
  );
  return matches.length === 1 ? matches[0] : null;
}

export function buildBankAccountProvisioningPlan({ apps = [], accounts = [], mappings = [] } = {}) {
  const assignedIds = new Set();
  return apps.map((app) => {
    const descriptor = getBankAppDescriptor(app);
    if (!descriptor) return null;

    const mappedAccount = accountForMapping(accounts, mappings, descriptor.sourceApp);
    if (mappedAccount) {
      assignedIds.add(mappedAccount.id);
      return { ...descriptor, account: mappedAccount, match: 'existing-mapping' };
    }

    const namedAccount = uniqueAccountMatch(accounts, 'name', descriptor.sourceLabel, assignedIds);
    if (namedAccount) {
      assignedIds.add(namedAccount.id);
      return { ...descriptor, account: namedAccount, match: 'account-name' };
    }

    const institutionAccount = uniqueAccountMatch(accounts, 'institution', descriptor.sourceLabel, assignedIds);
    if (institutionAccount) {
      assignedIds.add(institutionAccount.id);
      return { ...descriptor, account: institutionAccount, match: 'institution' };
    }

    return { ...descriptor, account: null, match: 'create' };
  }).filter(Boolean);
}

export function bankSourceKeyForPackage(packageName) {
  const pkg = String(packageName || '').trim().toLowerCase();
  if (pkg === 'com.bbva.bbvacontigo') return 'bbva';
  if (pkg === 'com.revolut.revolut') return 'revolut';
  return pkg ? `android:${pkg}` : '';
}

function todayInSpain(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

async function reactivateAccount(supabase, userId, account) {
  if (account.is_active !== false) return account;
  const { data, error } = await supabase.from('accounts')
    .update({ is_active: true, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', account.id)
    .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
    .single();
  if (error) throw error;
  return data;
}

/**
 * Provision accounts and notification-source mappings for the selected apps.
 * Existing mappings win, followed by one unique exact name/institution match.
 * New accounts start at zero; existing balances and transaction history are
 * never rewritten. Removing an app deactivates only its source mapping.
 */
export async function provisionBankAppAccounts({
  supabase,
  userId,
  apps = [],
  previousAuthorizedPackages = [],
  now = new Date(),
} = {}) {
  if (!supabase || !userId) throw new Error('No se pudo identificar tu sesión financiera.');

  const selectedApps = [...new Map(
    apps.map((app) => [String(app?.packageName || '').trim().toLowerCase(), app])
      .filter(([packageName]) => packageName)
  ).values()];

  const [accountsResult, mappingsResult] = await Promise.all([
    supabase.from('accounts')
      .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
      .eq('user_id', userId),
    supabase.from('account_notification_sources')
      .select('id, source_app, source_label, account_id, is_active')
      .eq('user_id', userId),
  ]);
  if (accountsResult.error) throw accountsResult.error;
  if (mappingsResult.error) throw mappingsResult.error;

  const accounts = [...(accountsResult.data || [])];
  const mappings = mappingsResult.data || [];
  const plan = buildBankAccountProvisioningPlan({ apps: selectedApps, accounts, mappings });
  const result = { created: [], reused: [], linked: [], deactivated: [] };

  for (const entry of plan) {
    let account = entry.account;
    if (account) {
      account = await reactivateAccount(supabase, userId, account);
      result.reused.push({ sourceLabel: entry.sourceLabel, account });
    } else {
      const payload = {
        user_id: userId,
        name: entry.sourceLabel,
        institution: entry.sourceLabel,
        account_type: entry.accountType,
        currency_code: 'EUR',
        opening_balance: 0,
        opening_balance_date: todayInSpain(now),
        is_active: true,
      };
      const { data, error } = await supabase.from('accounts')
        .insert(payload)
        .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
        .single();

      if (error?.code === '23505') {
        const { data: existing, error: lookupError } = await supabase.from('accounts')
          .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
          .eq('user_id', userId)
          .eq('name', entry.sourceLabel)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (!existing) throw error;
        account = await reactivateAccount(supabase, userId, existing);
        result.reused.push({ sourceLabel: entry.sourceLabel, account });
      } else {
        if (error) throw error;
        account = data;
        accounts.push(account);
        result.created.push({ sourceLabel: entry.sourceLabel, account });
      }
    }

    const { data: mapping, error: mappingError } = await supabase.from('account_notification_sources')
      .upsert({
        user_id: userId,
        source_app: entry.sourceApp,
        source_label: entry.sourceLabel,
        account_id: account.id,
        is_active: true,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,source_app' })
      .select('id, source_app, source_label, account_id, is_active')
      .single();
    if (mappingError) throw mappingError;
    result.linked.push(mapping);
  }

  const selectedSources = new Set(plan.map((entry) => entry.sourceApp));
  const removedSources = [...new Set(previousAuthorizedPackages
    .map(bankSourceKeyForPackage)
    .filter((sourceApp) => sourceApp && !selectedSources.has(sourceApp)))];

  if (removedSources.length > 0) {
    const { error } = await supabase.from('account_notification_sources')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .in('source_app', removedSources)
      .eq('is_active', true);
    if (error) throw error;
    result.deactivated = removedSources;
  }

  return result;
}
