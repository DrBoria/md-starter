<!-- Styles -->
import styled from "styled-components";

const Section = styled.section`
  padding: 18px;
  background: #f0f0f0;
  border-radius: 8px;
`;

const Title = styled.h2`
  font-size: 17px;
  color: #1a1a1a;
  letter-spacing: 0.4px;
`;

const Row = styled.div`
  display: flex;
  gap: 14px;
  box-shadow: 0 1px 3px #00000020;
`;

const Label = styled.span`
  cursor: pointer;
  opacity: 0.85;
`;

const TrackButton = styled.button`
  cursor: pointer;
`;

export const PromoBox = () => (
  <Section onMouseEnter={open}>
    <Title>Weekly deal</Title>
    <Row>
      <Badge tone="muted" count={2} />
      <Label>Ends soon</Label>
    </Row>
    <TrackButton type="button" aria-pressed={active} onClick={toggle}>
      Track
    </TrackButton>
  </Section>
);

export const PromoPanel = () => (
  <section
    className="p-[14px] bg-[#fafafa] rounded-[5px]"
    onMouseEnter={open}
  >
    <h2 className="text-[19px] text-[#0d0d0d] tracking-[0.6px]">
      Monthly offer
    </h2>
    <div className="flex gap-[10px] shadow-[0_1px_2px_#00000018]">
      <Badge tone="muted" count={2} />
      <span className="cursor-pointer opacity-95">Starts now</span>
    </div>
    <button
      type="button"
      aria-pressed={active}
      onClick={toggle}
      className="cursor-pointer"
    >
      Save
    </button>
  </section>
);
<!-- Styles -->


<!-- Utils -->
```ts
function calcScore(base: number, factor: number, bonus: number, penalty: number): number {
  let result = base * factor + Math.pow(bonus, 2) - Math.sqrt(Math.abs(penalty));

  if (result > 100 && factor >= 1.5) {
    result = result * 0.85 + (bonus > 10 ? bonus * 1.2 : bonus * 0.8);
  } else if (result > 50 && result <= 100) {
    result = result + (penalty < 0 ? Math.abs(penalty) * 0.5 : -penalty * 0.3);
  } else if (result <= 50 && base > 20) {
    result = (result < 0 ? 0 : result) * (factor > 1 ? factor : 1 / factor);
  } else {
    result = base > 0 ? base * 0.5 + bonus - penalty : 0;
  }

  return result > 200 ? 200 : result < 0 ? 0 : Math.round(result * 100) / 100;
}
```
```ts
function calcScore(base: number, factor: number, bonus: number, penalty: number): number {
  let result = base * factor + Math.pow(bonus, 2) - Math.sqrt(Math.abs(penalty));

  switch (true) {
    case result > 100 && factor >= 1.5: {
      let bonusPart;
      if (bonus > 10) {
        bonusPart = bonus * 1.2;
      } else {
        bonusPart = bonus * 0.8;
      }
      result = result * 0.85 + bonusPart;
      break;
    }
    case result > 50 && result <= 100: {
      if (penalty < 0) {
        result = result + Math.abs(penalty) * 0.5;
      } else {
        result = result - penalty * 0.3;
      }
      break;
    }
    case result <= 50 && base > 20: {
      let safeResult;
      if (result < 0) {
        safeResult = 0;
      } else {
        safeResult = result;
      }

      let multiplier;
      if (factor > 1) {
        multiplier = factor;
      } else {
        multiplier = 1 / factor;
      }

      result = safeResult * multiplier;
      break;
    }
    default: {
      if (base > 0) {
        result = base * 0.5 + bonus - penalty;
      } else {
        result = 0;
      }
      break;
    }
  }

  if (result > 200) {
    return 200;
  } else if (result < 0) {
    return 0;
  } else {
    return Math.round(result * 100) / 100;
  }
}
```
<!-- Utils -->



<!-- Entity -->
```ts
type FileContext = {
	abs?: string;
	rel: string;
	dir?: string;
	basename?: string;
	sf?: SourceFile;
	repoRoot?: string;
	aliases?: Record<string, string>;
	// The built architecture — present in a full run; the rule runtime
	// also serves plain fact sets (a test, a facet probe) without one.
	arch?: Arch;
	entities?: string[];
	entityCtx?: { present: string[]; candidates: FileFacts["candidates"] } | null;
	facts?: Facts | null;
	repoFiles?: string[];
	// Shared across the run: lets node-level checks report once per folder
	// instead of once per file inside it.
	dedupe?: Map<string, Set<string>>;
	// The object literals a set of code-entity slugs offers ACROSS the project —
	// the lazy resolution's source (only filled when a run has a project).
	objectsFor?: (slugs: readonly string[]) => ObjectLiteral[];
};

// What a per-file scan needs from the run: the resolver's own view of the repo
// (root, aliases, file list — ONE description, `utils/imports`) plus the parsed
// project. Depth and similarity walks take this view.
type ScanContext = ResolveContext & { project: Project };

export type { FileContext, ScanContext };
```


```ts
type _P<T> = { [K in keyof T]: T[K] };
type _R<T extends keyof any, V> = Record<T, V>;
type _M<K, V> = Map<K, V>;
type _S<V> = Set<V>;
type _A<T> = Array<T>;
type _RA<T> = ReadonlyArray<T>;
type _N = null;
type _U = undefined;

type _Fn<Args extends _RA<unknown>, Ret> = (..._: Args) => Ret;

type _Opt<T> = T | _U;
type _Nul<T> = T | _N;

type _EC<
	P extends _A<string> = _A<string>,
	C extends FileFacts["candidates"] = FileFacts["candidates"],
> = _Nul<{
	present: P;
	candidates: C;
}>;

interface _B0 {
	rel: string;
}

interface _B1 extends _B0 {
	abs?: _Opt<string>;
	dir?: _Opt<string>;
	basename?: _Opt<string>;
}

interface _B2 extends _B1 {
	sf?: _Opt<SourceFile>;
	repoRoot?: _Opt<string>;
	aliases?: _Opt<_R<string, string>>;
}

interface _B3 extends _B2 {
	arch?: _Opt<Arch>;
	entities?: _Opt<_A<string>>;
	entityCtx?: _Opt<_EC>;
}

interface _B4 extends _B3 {
	facts?: _Opt<_Nul<Facts>>;
	repoFiles?: _Opt<_A<string>>;
	dedupe?: _Opt<_M<string, _S<string>>>;
}

interface _B5 extends _B4 {
	objectsFor?: _Opt<_Fn<[_RA<string>], _A<ObjectLiteral>>>;
}

type _F<T> = T extends infer U ? _P<U> : never;

type FileContext = _F<_B5>;

interface _RCBase {
	// Зависит от определения ResolveContext в вашем модуле;
	// при пересечении с { project: Project } сохраняет эквивалентность.
}

type _SC<R, P> = R & { project: P };

type ScanContext = _F<_SC<ResolveContext, Project>>;

export type { FileContext, ScanContext };
```
<!-- Entity -->



<!-- Layout HTML  -->
<article class="card">
  <header>
    <h2>Заголовок карточки</h2>
  </header>
  <figure>
    <img src="image.jpg" alt="Краткое описание изображения" width="300" height="200">
  </figure>
  <p>Краткое описание содержимого карточки.</p>
  <footer>
    <a href="/details">Подробнее</a>
  </footer>
</article>



<div class="card">
  <div class="card-header">
    <div class="card-title">Заголовок карточки</div>
  </div>
  <div class="card-media">
    <img src="image.jpg" alt="Краткое описание изображения" width="300" height="200">
  </div>
  <div class="card-body">
    <div class="card-text">Краткое описание содержимого карточки.</div>
  </div>
  <div class="card-footer">
    <a href="/details">Подробнее</a>
  </div>
</div>
<!-- Layout HTML  -->
