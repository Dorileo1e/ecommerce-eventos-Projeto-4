# E-commerce Eventos

API de e-commerce com Node.js, TypeScript, Express, InversifyJS, Prisma e PostgreSQL. O envio de e-mail não acontece mais dentro da API: ela publica o pedido numa fila do Redis, e um worker, em outro container, lê a fila e envia o e-mail.

## Como rodar

```bash
cp .env.example .env
docker compose up --build
```

O Compose inicia quatro serviços: `banco`, `redis`, `api` e `worker`. A API fica em `http://localhost:3000`. O PostgreSQL e o Redis não publicam porta no computador.

Crie um pedido:

```bash
curl -X POST http://localhost:3000/orders \
-H "Content-Type: application/json" \
-d '{
  "customer": "cliente@ethereal.email",
  "items": [{ "productId": 1, "quantity": 1 }],
  "paymentMethod": "pix"
}'
```

A resposta traz `orderId` e `total`, sem esperar o e-mail. O e-mail aparece no log do worker:

```bash
docker compose logs -f worker
```

## Worker parado

Com o worker parado, os pedidos esperam na fila:

```bash
docker compose stop worker
```

Crie alguns pedidos e depois religue o worker. Os e-mails são enviados:

```bash
docker compose start worker
```

## Dois workers

```bash
docker compose up -d --scale worker=2
```

Cada pedido é enviado uma única vez, por apenas um dos workers.

## Buscar pedido

```bash
curl http://localhost:3000/orders/1
```

Retorna `200` com o pedido, `404` se ele não existir.

## Estrutura

```text
src/
├── container/
├── controllers/
├── domain/
├── lib/
├── payments/
├── providers/
├── queues/
├── repositories/
├── services/
├── app.ts
├── server.ts
└── worker.ts
docs/
└── adr-001-fila-de-email.md
```

A decisão de usar uma lista do Redis, e não publish/subscribe, está em [docs/adr-001-fila-de-email.md](docs/adr-001-fila-de-email.md).
