# React Bits integration

React Bits is configured as a source-component registry for this Vite + React + TypeScript + Tailwind CSS frontend. Components are copied into this app as editable source; React Bits is not added as a single runtime package.

## Add a component

Run commands from this directory (`frontend/`):

```bash
npx shadcn@latest add @react-bits/SplitText-TS-TW
```

Replace `SplitText-TS-TW` with the component and variant you want from the React Bits catalogue. `TS-TW` selects the TypeScript + Tailwind version. Review the component's documented peer dependencies and install only those required by that component.

## Components currently integrated

- `BlurText` — replaces the static public-home hero headline with an accessible, word-staggered focus reveal.
- `SpotlightCard` — replaces the plain public-home service-card surface with a restrained pointer-aware spotlight and border highlight.

Both are used as local editable source components in `src/components/`. The existing page copy, links, service data, and routing remain unchanged.

The `@` import alias points to `src/`, and `cn()` is available from `@/lib/utils`. Existing Tailwind theme tokens and the installed `motion` package are retained.

## Reference repository

The complete upstream repository is cloned separately at `../react-bits-reference/`. It is a reference/demo project and is intentionally not wired into the production app or its build.

## Watermelon UI registry

Watermelon is configured as a second shadcn-compatible source registry. Its components are installed as editable source files in this frontend; the full Watermelon showcase platform is not cloned or bundled into the production app.

- Registry alias: `@watermelon`
- Registry URL: `https://registry.watermelon.sh/r/{name}.json`
- Install a component from `frontend/` with: `npx shadcn@latest add @watermelon/<component-name>`
- Direct registry URL form: `npx shadcn@latest add https://registry.watermelon.sh/r/<component-name>.json`
- Installed and adapted `hero-22` as the public homepage hero in `src/components/ui/hero-22.tsx`. The upstream demo navigation and placeholder copy were replaced with the app's React Router destinations, API-driven tagline, existing image assets, brand colors, and reduced-motion handling.

Choose components from the Watermelon catalogue and review each component's dependencies, styling assumptions, accessibility, and license before adding it. The existing React 19, Tailwind CSS 3, Motion, routing, API contracts, and application workflows remain the compatibility baseline; do not upgrade the app to Watermelon's Tailwind CSS 4 stack just to consume registry components.