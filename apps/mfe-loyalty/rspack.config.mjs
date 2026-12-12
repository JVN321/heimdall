import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";
import rspack from "@rspack/core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(__dirname, "package.json"), "utf8"));

const isServe = process.argv.includes("serve");

/** Singleton so the host's React and query cache are the only ones on the page. */
const shared = {
  react: { singleton: true, requiredVersion: pkg.dependencies.react },
  "react-dom": { singleton: true, requiredVersion: pkg.dependencies["react-dom"] },
  "@tanstack/react-query": {
    singleton: true,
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
    // Auto resolves chunks against remoteEntry.js, so /remotes/<mfe>/ copies work.
    publicPath: "auto",
    clean: true,
  },
  resolve: {
    extensions: [".tsx", ".ts", ".jsx", ".js", ".json"],
    extensionAlias: {
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    },
  },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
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
    new ModuleFederationPlugin({
      name: "mfe_loyalty",
      filename: "remoteEntry.js",
      exposes: {
        "./Widget": "./src/index.ts",
      },
      shared,
      dts: false,
    }),
  ],
  devServer: {
    port: 3001,
    hot: true,
    historyApiFallback: true,
    // The host on :3000 loads remoteEntry.js and its chunks from this origin.
    headers: { "Access-Control-Allow-Origin": "*" },
  },
};
