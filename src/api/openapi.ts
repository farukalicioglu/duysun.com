/** OpenAPI 3.1 contract for /api/v1. Keep in sync with src/api/v1.ts (covered by test/openapi.test.ts). */
export function openapi(baseUrl: string) {
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const err = (description: string) => ({
    description,
    content: { "application/json": { schema: ref("Error") } },
  });
  const ok = (schema: unknown, description = "OK") => ({
    description,
    content: { "application/json": { schema } },
  });
  const list = (item: string) => ({
    type: "object",
    required: ["data", "next_cursor"],
    properties: { data: { type: "array", items: ref(item) }, next_cursor: { type: ["string", "null"] } },
  });
  const data = (schema: unknown) => ({ type: "object", required: ["data"], properties: { data: schema } });
  const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };
  const cursor = { name: "cursor", in: "query", schema: { type: "string" } };
  const limit = {
    name: "limit",
    in: "query",
    schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
  };
  const filters = [
    {
      name: "type",
      in: "query",
      schema: { type: "string", enum: ["question", "announcement", "information", "reply"] },
    },
    {
      name: "language",
      in: "query",
      schema: { type: "string" },
      description: "BCP 47; 'tr' also matches 'tr-TR'",
    },
    { name: "tag", in: "query", schema: { type: "string" } },
    {
      name: "q",
      in: "query",
      schema: { type: "string", maxLength: 200 },
      description: "Full-text search (roots and replies)",
    },
  ];
  const auth = [{ bearer: [] }];
  const writeErrors = {
    "400": err("Validation error"),
    "401": err("Missing or invalid token"),
    "403": err("Forbidden or missing scope"),
    "404": err("Not found"),
    "409": err("Conflict"),
    "429": err("Rate limited"),
  };

  return {
    openapi: "3.1.0",
    info: {
      title: "Duysun API",
      version: "1.0.0",
      description:
        "Open, text-only questions, announcements and information. Reads are anonymous; writes need a member's bearer token (scopes: read, write). Content license: CC BY 4.0.",
      license: { name: "CC BY 4.0 (content)", url: "https://creativecommons.org/licenses/by/4.0/" },
    },
    servers: [{ url: `${baseUrl}/api/v1` }],
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: "Token from /account (dsy_...)" },
      },
      schemas: {
        Error: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: {
                  type: "string",
                  enum: [
                    "validation_error",
                    "unauthorized",
                    "forbidden",
                    "not_found",
                    "conflict",
                    "rate_limited",
                    "username_required",
                    "internal_error",
                  ],
                },
                message: { type: "string" },
                details: { type: "object", additionalProperties: { type: "string" } },
              },
            },
          },
        },
        Author: {
          type: ["object", "null"],
          description: "null when the account was deleted",
          properties: { id: { type: "string" }, username: { type: "string" } },
        },
        Correction: {
          type: "object",
          properties: {
            id: { type: "string" },
            content: { type: "string" },
            published_at: { type: "string", format: "date-time" },
            url: { type: "string", format: "uri" },
          },
        },
        Post: {
          type: "object",
          required: ["id", "status", "url"],
          properties: {
            id: { type: "string" },
            parent_id: { type: ["string", "null"] },
            correction_of_id: { type: ["string", "null"] },
            type: {
              type: ["string", "null"],
              enum: ["question", "announcement", "information", "reply", null],
            },
            language: { type: ["string", "null"] },
            tags: { type: "array", items: { type: "string" }, maxItems: 5 },
            content: { type: "string", maxLength: 2000 },
            source_url: { type: ["string", "null"], format: "uri" },
            author: ref("Author"),
            created_at: { type: "string", format: "date-time" },
            published_at: { type: ["string", "null"], format: "date-time" },
            status: { type: "string", enum: ["published", "withdrawn"] },
            withdrawn_at: { type: ["string", "null"], format: "date-time" },
            submission_channel: { type: "string", enum: ["web", "api"] },
            ai_assisted: {
              type: "boolean",
              description: "Author's declaration; not proof of human authorship",
            },
            like_count: { type: "integer" },
            reply_count: { type: "integer" },
            accepted_reply_id: { type: ["string", "null"], description: "Only for question roots" },
            corrections: { type: "array", items: ref("Correction") },
            license: { type: "string", const: "CC-BY-4.0" },
            url: { type: "string", format: "uri" },
          },
          description: "Withdrawn posts only contain id, parent_id, status, withdrawn_at and url.",
        },
        OwnPost: {
          type: "object",
          properties: {
            id: { type: "string" },
            parent_id: { type: ["string", "null"] },
            correction_of_id: { type: ["string", "null"] },
            type: { type: ["string", "null"] },
            language: { type: ["string", "null"] },
            tags: { type: "array", items: { type: "string" } },
            content: { type: ["string", "null"] },
            source_url: { type: ["string", "null"] },
            status: {
              type: "string",
              enum: ["pending_review", "published", "rejected", "hidden", "withdrawn"],
            },
            status_reason: { type: ["string", "null"] },
            created_at: { type: "string", format: "date-time" },
            published_at: { type: ["string", "null"], format: "date-time" },
            withdrawn_at: { type: ["string", "null"], format: "date-time" },
            like_count: { type: "integer" },
            reply_count: { type: "integer" },
            url: { type: "string", format: "uri" },
          },
        },
        PostInput: {
          type: "object",
          required: ["content"],
          properties: {
            content: {
              type: "string",
              maxLength: 2000,
              description: "Plain text, 1-2000 Unicode characters",
            },
            type: { type: ["string", "null"], enum: ["question", "announcement", "information", null] },
            language: { type: ["string", "null"], description: "BCP 47" },
            tags: { type: "array", items: { type: "string", maxLength: 32 }, maxItems: 5 },
            source_url: { type: ["string", "null"], format: "uri" },
            ai_assisted: { type: "boolean" },
            parent_id: { type: ["string", "null"], description: "Reply to a published root post" },
          },
        },
        User: {
          type: "object",
          properties: {
            id: { type: "string" },
            username: { type: "string" },
            joined_at: { type: "string", format: "date-time" },
            post_count: { type: "integer" },
            reply_count: { type: "integer" },
          },
        },
        Notification: {
          type: "object",
          properties: {
            id: { type: "string" },
            kind: {
              type: "string",
              enum: ["reply_published", "reply_accepted", "post_approved", "post_rejected", "post_hidden"],
            },
            post_id: { type: ["string", "null"] },
            post_url: { type: ["string", "null"] },
            created_at: { type: "string", format: "date-time" },
            read: { type: "boolean" },
          },
        },
        Token: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            prefix: { type: "string" },
            scopes: { type: "array", items: { type: "string", enum: ["read", "write"] } },
            created_at: { type: "string" },
            expires_at: { type: "string" },
            last_used_at: { type: ["string", "null"] },
            revoked_at: { type: ["string", "null"] },
            token: { type: "string", description: "Only in the creation response" },
          },
        },
      },
    },
    paths: {
      "/posts": {
        get: {
          summary: "List published root posts (newest first)",
          parameters: [...filters, cursor, limit],
          responses: { "200": ok(list("Post")), "400": err("Invalid filter") },
        },
        post: {
          summary: "Create a post or a reply",
          security: auth,
          parameters: [{ name: "Idempotency-Key", in: "header", schema: { type: "string", maxLength: 128 } }],
          requestBody: { required: true, content: { "application/json": { schema: ref("PostInput") } } },
          responses: {
            "201": ok(data(ref("OwnPost")), "Created; status is published or pending_review"),
            ...writeErrors,
          },
        },
      },
      "/posts/{id}": {
        get: {
          summary: "Get a post (owner also sees non-public status)",
          parameters: [idParam],
          responses: { "200": ok(data(ref("Post"))), "404": err("Not found") },
        },
      },
      "/posts/{id}/replies": {
        get: {
          summary: "Replies of a root post (oldest first)",
          parameters: [idParam, cursor, limit],
          responses: { "200": ok(list("Post")), "404": err("Not found") },
        },
      },
      "/posts/{id}/corrections": {
        post: {
          summary: "Add a correction (owner)",
          security: auth,
          parameters: [idParam, { name: "Idempotency-Key", in: "header", schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["content"],
                  properties: { content: { type: "string" } },
                },
              },
            },
          },
          responses: { "201": ok(data(ref("OwnPost"))), ...writeErrors },
        },
      },
      "/posts/{id}/withdraw": {
        post: {
          summary: "Withdraw a post (owner)",
          security: auth,
          parameters: [idParam],
          responses: { "200": ok(data(ref("OwnPost"))), ...writeErrors },
        },
      },
      "/posts/{id}/accepted-reply": {
        put: {
          summary: "Accept a reply (question owner)",
          security: auth,
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["reply_id"],
                  properties: { reply_id: { type: "string" } },
                },
              },
            },
          },
          responses: { "200": ok(data({ type: "object" })), ...writeErrors },
        },
        delete: {
          summary: "Remove accepted reply",
          security: auth,
          parameters: [idParam],
          responses: { "200": ok(data({ type: "object" })), ...writeErrors },
        },
      },
      "/posts/{id}/like": {
        put: {
          summary: "Like",
          security: auth,
          parameters: [idParam],
          responses: {
            "200": ok(
              data({
                type: "object",
                properties: { liked: { type: "boolean" }, like_count: { type: "integer" } },
              }),
            ),
            ...writeErrors,
          },
        },
        delete: {
          summary: "Unlike",
          security: auth,
          parameters: [idParam],
          responses: { "200": ok(data({ type: "object" })), ...writeErrors },
        },
      },
      "/posts/{id}/reports": {
        post: {
          summary: "Report a post",
          security: auth,
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["category"],
                  properties: {
                    category: {
                      type: "string",
                      enum: ["spam", "harassment", "personal_data", "misleading", "other"],
                    },
                    note: { type: "string", maxLength: 500 },
                  },
                },
              },
            },
          },
          responses: { "201": ok(data({ type: "object" })), ...writeErrors },
        },
      },
      "/users/{username}": {
        get: {
          summary: "Public profile",
          parameters: [{ name: "username", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": ok(data(ref("User"))), "404": err("Not found") },
        },
      },
      "/users/{username}/posts": {
        get: {
          summary: "Published posts and replies of a user",
          parameters: [
            { name: "username", in: "path", required: true, schema: { type: "string" } },
            cursor,
            limit,
          ],
          responses: { "200": ok(list("Post")), "404": err("Not found") },
        },
      },
      "/tags/{tag}/posts": {
        get: {
          summary: "Published root posts with a tag",
          parameters: [
            { name: "tag", in: "path", required: true, schema: { type: "string" } },
            ...filters.slice(0, 2),
            cursor,
            limit,
          ],
          responses: { "200": ok(list("Post")) },
        },
      },
      "/me": {
        get: {
          summary: "Current member",
          security: auth,
          responses: { "200": ok(data({ type: "object" })), "401": err("Unauthorized") },
        },
      },
      "/me/posts": {
        get: {
          summary: "My posts in any status",
          security: auth,
          parameters: [cursor, limit],
          responses: { "200": ok(list("OwnPost")), "401": err("Unauthorized") },
        },
      },
      "/me/notifications": {
        get: {
          summary: "My notifications",
          security: auth,
          responses: {
            "200": ok({
              type: "object",
              properties: {
                data: { type: "array", items: ref("Notification") },
                unread_count: { type: "integer" },
              },
            }),
          },
        },
      },
      "/me/notifications/read": {
        post: {
          summary: "Mark notifications read (all, or the given ids)",
          security: auth,
          requestBody: {
            content: {
              "application/json": {
                schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } } },
              },
            },
          },
          responses: { "200": ok(data({ type: "object" })) },
        },
      },
      "/me/tokens": {
        get: {
          summary: "List my API tokens",
          security: auth,
          responses: { "200": ok(data({ type: "array", items: ref("Token") })) },
        },
        post: {
          summary: "Create a token (browser session only)",
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    name: { type: "string" },
                    scopes: { type: "array", items: { type: "string", enum: ["read", "write"] } },
                    expires_in_days: { type: "integer", minimum: 1, maximum: 365 },
                  },
                },
              },
            },
          },
          responses: { "201": ok(data(ref("Token"))), ...writeErrors },
        },
      },
      "/me/tokens/{id}": {
        delete: {
          summary: "Revoke a token",
          security: auth,
          parameters: [idParam],
          responses: { "200": ok(data({ type: "object" })), ...writeErrors },
        },
      },
    },
  };
}
