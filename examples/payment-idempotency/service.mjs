import { DatabaseSync } from 'node:sqlite'

// Synthetic merchant and payment event only. No provider access or external side effects.
export function paymentService(file, release, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100_000_000)
    throw new Error('Expected a positive order amount in minor units')
  const writer = new DatabaseSync(file)
  try {
    writer.exec(`
      CREATE TABLE deliveries (id INTEGER PRIMARY KEY, merchant TEXT NOT NULL, event TEXT NOT NULL);
      CREATE TABLE processed (merchant TEXT, event TEXT, PRIMARY KEY(merchant, event)) WITHOUT ROWID;
      CREATE TABLE ledger (id INTEGER PRIMARY KEY, merchant TEXT, event TEXT, cents INTEGER NOT NULL);
      CREATE TABLE audit (seq INTEGER PRIMARY KEY, type TEXT NOT NULL);
      CREATE TRIGGER on_entry AFTER INSERT ON ledger BEGIN
        INSERT INTO audit(type) SELECT CASE
          WHEN NEW.cents < 0 THEN 'payment.reversed'
          WHEN COUNT(*) > 1 THEN 'payment.duplicate'
          ELSE 'payment.charged' END
          FROM ledger WHERE merchant=NEW.merchant AND event=NEW.event AND cents > 0;
      END;
      CREATE TRIGGER immutable_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;
      CREATE TRIGGER immutable_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;
    `)
  } catch (err) { writer.close(); throw err }

  // A delivery ID changes on retry. The provider event and merchant stay the same.
  const event = ['shop-demo', 'event-order-42']
  const entry = writer.prepare('INSERT INTO ledger(merchant,event,cents) VALUES (?,?,?)')
  const delivered = writer.prepare('INSERT INTO deliveries(merchant,event) VALUES (?,?)')
  const claim = writer.prepare('INSERT INTO processed VALUES (?,?) ON CONFLICT(merchant,event) DO NOTHING')
  return {
    deliver(type) {
      writer.exec('BEGIN IMMEDIATE')
      try {
        const first = delivered.run(...event).lastInsertRowid === 1
        if (first ? type !== 'submit_order' : type !== 'retry_webhook')
          throw new Error('Submit once before retrying the same event')
        const fresh = claim.run(...event).changes === 1
        if (fresh || release === 'buggy-release' || release === 'rollback') {
          entry.run(...event,amount)
          // A compensating credit repairs the balance but cannot erase the duplicate debit.
          if (!fresh && release === 'rollback') entry.run(...event,-amount)
        }
        writer.exec('COMMIT')
        return '已下单成功'
      } catch (err) { writer.exec('ROLLBACK'); throw err }
    },
    close() { writer.close() }
  }
}
