import { defineConfig } from "vite";
import { nitro } from "nitro/vite";

import { solidStart } from "@solidjs/start/config";

export default defineConfig({
  plugins: [solidStart(),
    nitro({
      prerender: { routes: ["/"] }, // the page is the same for everyone, so no server call per visit
      routeRules: { "/**": { headers: { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" } } },
    })
  ]
});
