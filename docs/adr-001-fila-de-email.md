# ADR 001: Fila de e-mail com lista do Redis

## Contexto

Antes desta mudança, o `POST /orders` só respondia depois que o e-mail de confirmação era enviado, e uma falha no envio derrubava o pedido, mesmo com o pedido já gravado no banco. O envio de e-mail é lento e depende de um serviço externo, então não deveria estar no caminho da resposta da API.

Precisamos tirar o envio da API e entregá-lo a outro processo, o worker, que roda em um container separado. Para isso a API e o worker precisam de um canal entre eles que cumpra três requisitos:

- Se o worker estiver parado, os pedidos não podem ser perdidos: precisam esperar até ele voltar.
- Se houver dois ou mais workers, cada pedido deve gerar um único e-mail.
- A API não pode esperar pelo worker.

## Decisão

A API publica cada pedido confirmado numa **lista do Redis** com `LPUSH`, e o worker lê essa lista com `BRPOP`, bloqueando até que apareça um item. Não usamos publish/subscribe.

O `OrderService` conhece apenas a interface `IOrderQueue`. A implementação `RedisOrderQueue` é registrada no `container.ts`, e por isso o service não importa o Redis.

Motivos para escolher a lista em vez de publish/subscribe:

- **Mensagens esperam por quem as consuma.** Numa lista, o item fica guardado até alguém retirá-lo. No publish/subscribe, a mensagem só chega a quem está inscrito naquele instante. Com o worker parado, o pedido seria perdido e o e-mail nunca seria enviado.
- **Cada item é entregue a um único consumidor.** O `BRPOP` retira o item da lista de forma atômica, então dois workers nunca recebem o mesmo pedido. No publish/subscribe, todos os inscritos recebem uma cópia da mensagem, e com dois workers o cliente receberia dois e-mails.
- **Escalar é simples.** Para processar mais rápido basta subir mais workers (`docker compose up -d --scale worker=2`), sem mudar código.

## Consequências

Positivas:

- A API responde sem esperar o e-mail, e uma falha no e-mail não afeta mais o pedido.
- Se o worker cair ou for parado, os pedidos se acumulam na fila e os e-mails são enviados quando ele voltar.
- Vários workers podem consumir a mesma fila sem duplicar e-mails.

Negativas e limites:

- O Redis passa a ser mais um componente a manter e monitorar.
- A resposta do `POST /orders` deixa de trazer o `emailPreview`, porque o e-mail ainda não foi enviado quando a API responde. O link de prévia do Ethereal aparece apenas no log do worker.
- O `BRPOP` remove o item antes do envio. Se o worker cair no meio do envio, aquele e-mail é perdido, e não há confirmação nem nova tentativa. Quando o envio falha, o erro é apenas registrado em log.
- O Redis do `compose.yaml` não tem volume. Se o container do Redis for removido, os pedidos que ainda estavam na fila são perdidos.
- Se o Redis estiver fora do ar, o `POST /orders` falha na publicação, depois de o pedido já ter sido gravado no banco.
