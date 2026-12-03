// Node.js 표준 라이브러리만 사용하는 선택 사항의 로컬 정적 서버입니다.
var http = require("node:http");
var fs = require("node:fs");
var path = require("node:path");
var root = path.resolve(__dirname, "..");
var port = Number(process.env.PORT || 5500);
var demo = process.argv.includes("--demo");
var emulator = process.argv.includes("--emulator");
var types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".geojson": "application/geo+json",
};

var server = http.createServer(function (request, response) {
  var pathname;
  try {
    pathname = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
  } catch (error) {
    response.writeHead(400);
    response.end("Bad request");
    return;
  }
  if (pathname === "/") pathname = "/login.html";
  var file = path.resolve(root, "." + pathname);
  var relative = path.relative(root, file);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    relative.split(path.sep).some(function (part) {
      return part.startsWith(".");
    })
  ) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  var type = types[path.extname(file)];
  if (!type) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  if (pathname === "/js/firebase-config.js" && (demo || emulator)) {
    response.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
    });
    var config = emulator
      ? {
          apiKey: "demo-api-key",
          authDomain: "localhost",
          projectId: "demo-splace",
          appId: "1:123456:web:abc123",
        }
      : {};
    response.end(
      "window.SPLACE_FIREBASE_CONFIG = " +
        JSON.stringify(config) +
        "; window.SPLACE_USE_FIREBASE_EMULATORS = " +
        emulator +
        ";",
    );
    return;
  }
  fs.readFile(file, function (error, data) {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type":
        type + (type.startsWith("text/") ? "; charset=utf-8" : ""),
      "Cache-Control": "no-store",
    });
    response.end(data);
  });
});

server.on("error", function (error) {
  if (error.code === "EADDRINUSE") {
    port++;
    server.listen(port, "127.0.0.1");
  } else {
    console.error(error.message);
    process.exitCode = 1;
  }
});
server.listen(port, "127.0.0.1", function () {
  console.log(
    "Splace: http://127.0.0.1:" + server.address().port + "/login.html",
  );
});
