# DeliveryDiff

[Попробовать в браузере](https://darksoft010210.github.io/deliverydiff/) · [English playground](https://darksoft010210.github.io/deliverydiff/?lang=en) · [API](#api) · [Модуль](docs/deliverydiff.mjs) · [Типы](docs/deliverydiff.d.mts) · [MIT](LICENSE)

Магазин дважды прислал событие `evt_8042`. В первый раз сумма была 2 490 ₽, во второй — 2 790 ₽. Если отбросить повтор по номеру, изменение пройдёт незамеченным. Если создать вторую сделку, в CRM появится дубль.

DeliveryDiff — небольшая библиотека JavaScript без зависимостей. Она сравнивает два JSON по ключу события и показывает, что изменилось. Номер попытки и время доставки можно исключить. Попробуйте поменять сумму в редакторе и вернуть её обратно.

| Посмотреть пример | Вывод | Что проверить |
| --- | --- | --- |
| [Сумма изменилась](https://darksoft010210.github.io/deliverydiff/) | `conflict` | Ключ прежний, поле `/order/amount` изменилось. |
| [Повторная доставка](https://darksoft010210.github.io/deliverydiff/?case=repeat) | `repeat` | Изменились только исключённые поля. |
| [Другой заказ](https://darksoft010210.github.io/deliverydiff/?case=different) | `different` | У событий разные ключи. |

В редакторе используются вымышленные заказы. Ввод обрабатывается в браузере. В скачиваемом JSON остаются пути и виды изменений. Имена полей иногда содержат чувствительные данные, поэтому проверьте их перед передачей отчёта. Вставляйте только обезличенные данные.

## JavaScript

Save [deliverydiff.mjs](docs/deliverydiff.mjs) alongside a script named `example.mjs`. For TypeScript, keep [deliverydiff.d.mts](docs/deliverydiff.d.mts) next to the module. Run `node example.mjs` or import the module from a browser using `<script type="module">`.

```js
import { compareDeliveries, parseDelivery } from './deliverydiff.mjs'

const first = parseDelivery('{"id":"evt_8042","order":{"amount":2490},"attempt":1}')
const next  = parseDelivery('{"id":"evt_8042","order":{"amount":2790},"attempt":2}')

const report = compareDeliveries(first, next, { ignore: ['/attempt'] })
console.log(report.status)  // conflict
console.log(report.changes) // [{ path: '/order/amount', kind: 'changed' }]
console.log(report.ignored) // ['/attempt']
```

## API

### `compareDeliveries(first, next, options?)`

Compares two plain JSON objects. The inputs stay unchanged. Choose a stable **event** ID. Two notifications about the same order can represent separate business events, so the order number alone may be the wrong key.

| Option | Default | Meaning |
| --- | --- | --- |
| `key` | `'/id'` | [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) to a non-blank string or safe integer on both deliveries. A numeric ID differs from a string ID. |
| `ignore` | `[]` | Exact pointers to excluded subtrees. No wildcards. An exclusion cannot contain, equal or sit inside the event key. |
| `limit` | `50` | Maximum number of entries in **each** list, from 1 to 1,000. Counts and classification cover the entire comparison. |

The result is `different` if event keys differ, `conflict` if the same key has a material change, and `repeat` otherwise. The result holds no payload values.

- `changes` lists `{ path, kind }` with kind `added`, `removed` or `changed`. Object keys are sorted. Array order matters. Missing fields differ from explicit `null`.
- A whole added, removed or retyped branch gets one entry at the branch path. Ignoring a child does not hide a missing parent. For keys with slashes or tildes use `~1` or `~0`. For example, `/data/a~1b` addresses the property `a/b` inside `data`.
- `ignored` lists only excluded paths that actually changed. `changeCount` and `ignoredCount` give the full totals. `truncated` indicates that a list was shortened.

### `parseDelivery(text)`

Use this when the original request body is available as JSON text. A normal parser can silently collapse duplicate fields or round large numbers. This function rejects duplicate member names, unsafe integers and decimal tokens that change when converted to a JavaScript number and back. Use strings for exact amounts, long IDs or significant trailing zeros. Already parsed objects cannot recover lost digits or overwritten keys.

Both entry points throw `DeliveryError` with a stable `code`. Inspect the code instead of matching the English message.

| Code | Check |
| --- | --- |
| `JSON`, `ROOT`, `DUPLICATE` | Valid JSON text with a single object at the root and unique names within each object. |
| `IDENTITY`, `OPTIONS` | Accessible event key, valid pointers, known option names and an integer limit. |
| `NUMBER`, `VALUE` | Use plain JSON data. Avoid getters, proxies, cycles, sparse arrays and unsafe numeric values. |
| `LIMIT` | Up to 262,144 UTF-16 code units in the source text and separately across keys and strings, 25,000 values per input, depth 64, and 4,096 code units per comparison path. |

This library helps inspect retries. The receiving application still needs to authenticate notifications, scope IDs by sender and store processing decisions atomically. A matching payload alone cannot prove that a previous transaction succeeded.

## Local checks

With Node.js 22, run `node --test` from the repository root. No package install is required. To run the playground, serve the `docs` directory locally, for example with `python -m http.server 8080 --bind 127.0.0.1 --directory docs`. Open [localhost](http://127.0.0.1:8080/).

[Report a bug](https://github.com/DarkSoft010210/deliverydiff/issues/new?template=bug.yml) with a minimal synthetic example. Remove credentials, customer details and real webhook bodies first.

## License

DeliveryDiff is available under the [MIT License](LICENSE). Keep the copyright and permission notice when sharing copies or substantial portions of the software. Both standalone module files include the full notice.
