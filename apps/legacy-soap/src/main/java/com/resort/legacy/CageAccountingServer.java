package com.resort.legacy;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

/**
 * Legacy cage-accounting stand-in.
 *
 * <p>In production this is a JAX-WS service on an on-premise server behind the
 * casino DMZ. Here it speaks real SOAP/XML over HTTP so the adapter, the circuit
 * breaker and the DLQ can be exercised against something that behaves like the
 * real thing — not against a JSON mock.
 *
 * <p>P0 deliberately uses only the JDK HttpServer so the module compiles with no
 * network access. P7 replaces this with JAX-WS, a real WSDL and idempotent
 * settlement.
 */
public final class CageAccountingServer {

  private static final String NS = "http://resort.example/legacy/cage";

  private CageAccountingServer() {}

  public static void main(String[] args) throws IOException {
    int port = Integer.parseInt(System.getenv().getOrDefault("LEGACY_SOAP_PORT", "8090"));
    HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);

    server.createContext("/cage", CageAccountingServer::handleSoap);
    server.createContext("/healthz", exchange -> respond(exchange, 200, "text/plain", "ok"));
    server.start();

    System.out.println("legacy-soap listening on :" + port);
  }

  private static void handleSoap(HttpExchange exchange) throws IOException {
    String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
    String response = body.contains("postCompSettlement") ? settlementEnvelope() : balanceEnvelope();
    respond(exchange, 200, "text/xml; charset=utf-8", response);
  }

  private static String balanceEnvelope() {
    return """
        <?xml version="1.0" encoding="UTF-8"?>
        <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cage="%s">
          <soapenv:Body>
            <cage:getMemberBalanceResponse>
              <cage:memberId>CAGE-DEMO-0001</cage:memberId>
              <cage:tier>GOLD</cage:tier>
              <cage:points>12400</cage:points>
              <cage:floorSpendTodayCents>18500</cage:floorSpendTodayCents>
            </cage:getMemberBalanceResponse>
          </soapenv:Body>
        </soapenv:Envelope>
        """.formatted(NS);
  }

  private static String settlementEnvelope() {
    return """
        <?xml version="1.0" encoding="UTF-8"?>
        <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cage="%s">
          <soapenv:Body>
            <cage:postCompSettlementResponse>
              <cage:accepted>true</cage:accepted>
              <cage:receiptId>RCPT-DEMO-0001</cage:receiptId>
            </cage:postCompSettlementResponse>
          </soapenv:Body>
        </soapenv:Envelope>
        """.formatted(NS);
  }

  private static void respond(HttpExchange exchange, int status, String contentType, String body)
      throws IOException {
    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.getResponseHeaders().set("Content-Type", contentType);
    exchange.sendResponseHeaders(status, bytes.length);
    try (OutputStream out = exchange.getResponseBody()) {
      out.write(bytes);
    }
  }
}
