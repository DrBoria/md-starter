---
trigger: always_on
---

## Пути в этом репозитории

- Путь репозитория везде — `/home/legion/Documents/fun/md-starter` (так opened VS Code, так хранятся сессии). `/home` — симлинк на `/var/home`, но написание `/var/home/...` запрещено: проверка «файл внутри workspace» сравнивает строки с корнем сессии, и любой `edit`/`write` с `/var/home/...` приводит к вопросу владельцу.
- В bash начинать с `cd /home/legion/Documents/fun/md-starter`; в `edit`/`write` — только пути, начинающиеся с `/home/legion/...`. Если `pwd` показал `/var/home/...` — не использовать его в путях.
- В коде и тестах — никаких абсолютных путей машины. Корень репозитория или путь к файлу получать относительно `import.meta.url` (`fileURLToPath(new URL("../..", import.meta.url))`) либо через `process.cwd()`; тесты должны работать в любом клоне.
