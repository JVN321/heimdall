import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";
import rspack from "@rspack/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(__dirname, "package.json"), "utf8"));

// `rspack serve` and `rspack build` share this file; the command decides dev vs prod.
const isServe = process.argv.includes("serve");

/** Remote entry locations: local remotes in dev, assembled copies in the PWA/APK. */
const remoteBases = {
  mfe_loyalty: isServe ? "http://localhost:3001" : "/remotes/mfe-loyalty",
  mfe_shows: isServe ? "http://localhost:3002" : "/remotes/mfe-shows",
  mfe_limits: isServe ? "http://localhost:3003" : "/remotes/mfe-limits",
};

/** One copy of React and one query cache, or SSE invalidation and hooks break. */
const shared = {
  react: { singleton: true, eager: true, requiredVersion: pkg.dependencies.react },
  "react-dom": { singleton: true, eager: true, requiredVersion: pkg.dependencies["react-dom"] },
  "@tanstack/react-query": {
    singleton: true,
    eager: true,
    requiredVersion: pkg.dependencies["@tanstack/react-query"],
  },
};

/** @type {import("@rspack/core").Configuration} */
export default {
  mode: isServe ? "development" : "production",
  context: __dirname,
  entry: "./src/main.tsx",
  devtool: isServe ? "eval-cheap-module-source-map" : "source-map",
  output: {
    path: path.join(__dirname, "dist"),
    filename: isServe ? "[name].js" : "[name].[contenthash:8].js",
    chunkFilename: isServe ? "[name].js" : "[name].[contenthash:8].js",
    publicPath: "auto",
    clean: true,
  },
  resolve: {
    extensions: [".tsx", ".ts", ".jsx", ".js", ".json"],
    // Sources use Node-style `.js` specifiers while the files are `.ts`/`.tsx`.
    extensionAlias: {
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    },
  },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
        // Workspace packages are symlinked to source outside node_modules.
        exclude: /node_modules/,
        use: {
          loader: "builtin:swc-loader",
          options: {
            jsc: {
              parser: { syntax: "typescript", tsx: true },
              transform: { react: { runtime: "automatic", development: isServe } },
            },
          },
        },
      },
    ],
  },
  plugins: [
    new rspack.HtmlRspackPlugin({ template: "./index.html" }),
    // PWA assets are static: copied verbatim next to the emitted bundles.
    new rspack.CopyRspackPlugin({ patterns: [{ from: "public", to: "." }] }),
    new ModuleFederationPlugin({
      name: "web_shell",
      remotes: {
        mfe_loyalty: `mfe_loyalty@${remoteBases.mfe_loyalty}/remoteEntry.js`,
        mfe_shows: `mfe_shows@${remoteBases.mfe_shows}/remoteEntry.js`,
        mfe_limits: `mfe_limits@${remoteBases.mfe_limits}/remoteEntry.js`,
      },
      shared,
      // Host types for remotes live in src/remotes.d.ts; remote .d.ts generation is opt-in.
      dts: false,
    }),
  ],
  devServer: {
    port: 3000,
    hot: true,
    historyApiFallback: true,
    proxy: [
      // Cookies and SSE are same-origin from the browser's point of view.
      { context: ["/graphql"], target: "http://localhost:4001", changeOrigin: true, ws: false },
      { context: ["/events"], target: "http://localhost:4010", changeOrigin: true, ws: false },
    ],
  },
};
