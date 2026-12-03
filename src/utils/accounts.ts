import type { Account } from '../types';

export function findCashAccount(accounts: Account[]): Account | undefined {
  return accounts.find((a) => a.id === 'acc_cash') || accounts.find((a) => a.type === 'cash' && !a.isArchived);
}

export function findVodafoneAccount(accounts: Account[]): Account | undefined {
  return (
    accounts.find((a) => a.id === 'acc_voda_cash' || a.id === 'acc_voda') ||
    accounts.find((a) => a.type === 'vodafone_cash' && !a.isArchived)
  );
}

export function findInstapayAccount(accounts: Account[]): Account | undefined {
  return (
    accounts.find((a) => a.id === 'acc_insta' || a.id === 'acc_instapay') ||
    accounts.find((a) => a.type === 'instapay' && !a.isArchived)
  );
}

export function findFawryMainAccount(accounts: Account[]): Account | undefined {
  return (
    accounts.find((a) => a.id === 'acc_fawry_main' || a.id === 'acc_fawry') ||
    accounts.find((a) => (a.type === 'fawry_main' || a.type === 'fawry') && !a.isArchived)
  );
}
