# Canvas Chronicle

Canvas Chronicle, uygulamalarınıza geri alma ve yineleme desteği ekleyen TypeScript paketleri sunar. Çekirdek paket işlem geçmişini yönetir, React hook’ları bu geçmişi arayüze bağlar ve Konva komutları çizim nesneleri üzerindeki değişiklikleri geri alınabilir hâle getirir.

## npm paketleri

| Paket | Kullanım | Gereksinim |
| --- | --- | --- |
| [`@canvas-chronicle/core`](https://www.npmjs.com/package/@canvas-chronicle/core) | Komutları çalıştırma, kaydetme, geri alma ve yineleme | Node.js 20.19+ |
| [`@canvas-chronicle/react`](https://www.npmjs.com/package/@canvas-chronicle/react) | Geçmiş durumunu izleyen ve klavye kısayollarını bağlayan hook’lar | React 18 veya 19 |
| [`@canvas-chronicle/konva`](https://www.npmjs.com/package/@canvas-chronicle/konva) | Konva nesnelerini ekleme, silme, sıralama ve güncelleme komutları | Konva 10 |

Paketler ESM biçiminde yayımlanır ve TypeScript tür bildirimlerini içerir.

## Kurulum

Çekirdek geçmiş yöneticisi için:

```bash
npm install @canvas-chronicle/core
```

React ve Konva kullanan bir uygulamada üç paketi birlikte kurmak için:

```bash
npm install @canvas-chronicle/core @canvas-chronicle/react @canvas-chronicle/konva
```

React ve Konva paketlerini ayrı ayrı da kurabilirsiniz. Kullanacağınız entegrasyon için tabloda belirtilen uyumlu `react` veya `konva` sürümünü projenize ekleyin.

## Kullanım

`createHistory()` ile bir geçmiş oluşturun. `execute()` komutu çalıştırıp geçmişe ekler. Her komut, değişikliği uygulayan `apply()` ve önceki durumu geri yükleyen `revert()` işlevlerini tanımlar.

```ts
import { createHistory } from '@canvas-chronicle/core';

const history = createHistory();
let count = 0;

history.execute({
  label: 'Sayacı artır',
  apply: () => { count += 1; },
  revert: () => { count -= 1; },
});

console.log(count); // 1
history.undo();
console.log(count); // 0
history.redo();
console.log(count); // 1
```

React bileşenlerinde `useHistory(history)` ile `canUndo`, `canRedo` ve `entries` değerlerini izleyebilir, `undo` ve `redo` işlevlerini düğmelere bağlayabilirsiniz. `useHistoryShortcuts(history, scope)` kısayolları bir DOM öğesinin kapsamına bağlar. Konva tarafında `history.execute(addNode(layer, shape))` ile sahneye bağlı bir katmana şekil ekleyebilir ve bu eklemeyi geri alabilirsiniz.

## Demo uygulaması

Depodaki `apps/demo`, React ve Konva ile oluşturulmuş bir çizim editörüdür.

- Dikdörtgen, daire ve kalem araçları
- Nesne seçme, taşıma ve sıralama
- Nesne silme
- Geri al ve yinele (`Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z`)
- İşlem geçmişini gösteren zaman çizelgesi

Demoyu yerelde çalıştırmak için Node.js `^20.19.0` veya `>=22.12.0` ve pnpm 10 gerekir. Depo kökünde şu komutları çalıştırın.

```bash
pnpm install
pnpm dev
```

## Kullanılabilir komutlar

```bash
pnpm build       # Tüm paketleri derler
pnpm test        # Testleri çalıştırır
pnpm typecheck   # Tür kontrolü yapar
pnpm lint        # Kod biçim ve lint kontrollerini çalıştırır
```

## İletişim

Sorularınız, geri bildirimleriniz veya iş birliği fırsatları için dilediğiniz zaman iletişime geçebilirsiniz.

🌐 **Website**  
https://www.yusuftan.com.tr

💼 **LinkedIn**  
https://www.linkedin.com/in/yusuftann/

📧 **Email**  
yusuftan41@hotmail.com