import type { FeeRecord } from "@dukastack/reconciliation";

/** Append-only store of metered take-rate lines (REC-3). */
export interface FeeStore {
  record(fee: FeeRecord): Promise<void>;
  listByMerchant(merchantId: string): Promise<readonly FeeRecord[]>;
}

export class InMemoryFeeStore implements FeeStore {
  private readonly fees: FeeRecord[] = [];

  async record(fee: FeeRecord): Promise<void> {
    this.fees.push(fee);
  }

  async listByMerchant(merchantId: string): Promise<readonly FeeRecord[]> {
    return this.fees.filter((f) => f.merchantId === merchantId);
  }
}
