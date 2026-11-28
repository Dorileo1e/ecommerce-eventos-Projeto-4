import { injectable } from 'inversify';
import { createClient } from 'redis';
import logger from '../lib/logger';
import { Order } from '../domain/Order';
import { IOrderQueue } from './IOrderQueue';

export const ORDER_QUEUE_KEY = 'fila:pedidos';

type RedisClient = ReturnType<typeof createClient>;

@injectable()
export class RedisOrderQueue implements IOrderQueue {
  private connection: Promise<RedisClient> | null = null;

  async publish(order: Order): Promise<void> {
    const client = await this.connect();
    await client.lPush(ORDER_QUEUE_KEY, JSON.stringify(order));
    logger.info(`Pedido #${order.id} publicado na fila`);
  }

  private connect(): Promise<RedisClient> {
    if (!this.connection) {
      const client = createClient({ url: process.env.REDIS_URL });
      client.on('error', (error) => logger.error(`Erro no Redis: ${error.message}`));
      this.connection = client.connect().catch((error) => {
        this.connection = null;
        throw error;
      });
    }
    return this.connection;
  }
}
