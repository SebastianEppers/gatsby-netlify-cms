/**
 * The bot's internal domain model. Broker payloads are normalised into these
 * shapes in `client.ts`, so the agents and the risk engine never depend on the
 * exact JSON Smartbroker+ happens to return.
 */

export type Account = {
  id: string;
  name?: string;
  currency: string;
  cash: number;
  /** Cash + market value of all positions. */
  totalValue: number;
};

export type Position = {
  symbol: string;
  isin?: string;
  quantity: number;
  averagePrice: number;
  lastPrice: number;
  marketValue: number;
  unrealizedPnl: number;
};

export type Quote = {
  symbol: string;
  bid?: number;
  ask?: number;
  last: number;
  currency: string;
  timestamp: string;
  previousClose?: number;
};

export type Candle = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type OrderSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit';

export type OrderRequest = {
  accountId: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  type: OrderType;
  limitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  /** Free-text tag written to the journal, not sent to the broker. */
  reference?: string;
};

export type OrderResult = {
  orderId: string;
  status: string;
  filledQuantity?: number;
  averageFillPrice?: number;
  submittedAt: string;
  simulated: boolean;
};

export interface Broker {
  listAccounts(): Promise<Account[]>;
  getPositions(accountId: string): Promise<Position[]>;
  getQuote(symbol: string): Promise<Quote>;
  getCandles(symbol: string, lookback: number): Promise<Candle[]>;
  placeOrder(order: OrderRequest): Promise<OrderResult>;
}
