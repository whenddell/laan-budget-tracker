
const express = require("express");
const { requireUser } = require("../config/supabase");
const {
  transactionInput,
  tripInput,
  budgetInput
} = require("../lib/validation");

const router = express.Router();

// All routes require an authenticated user.
router.use(requireUser);

// Database configuration.
const RESOURCES = Object.freeze({
  transactions: {
    table: "transactions_v2",
    columns: "id,kind,amount,category,note,occurred_on,created_at",
    orderBy: ["occurred_on", "created_at"],
    limit: 500,
    validate: transactionInput,
    label: "Transaction"
  },

  trips: {
    table: "trips_v2",
    columns: "id,destination,currency,budget_php,start_date,created_at",
    orderBy: ["created_at"],
    limit: 100,
    validate: tripInput,
    label: "Trip"
  }
});

// Accept standard UUID strings.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Forward asynchronous errors to Express.
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve()
    .then(() => handler(req, res))
    .catch(next);
};

/**
 * Handles authenticated Laan database operations.
 *
 * The controller uses the Supabase client supplied
 * by the requireUser middleware through req.db.
 */
class LaanDataController {
  constructor(resources) {
    this.resources = resources;
    this.budgetTable = "budgets_v2";
  }

  // Centralized database error handling.
  databaseError(res, error) {
    console.error("Database query failed:", {
      code: error.code,
      message: error.message
    });

    return res.status(500).json({
      error:
        "Database request failed. Check your Supabase schema and RLS policies."
    });
  }

  /**
   * Retrieve records belonging to the signed-in user.
   */
  async getAll(req, res, resourceName) {
    const resource = this.resources[resourceName];

    let query = req.db
      .from(resource.table)
      .select(resource.columns)
      .eq("user_id", req.user.id);

    for (const column of resource.orderBy) {
      query = query.order(column, {
        ascending: false
      });
    }

    const { data, error } = await query.limit(resource.limit);

    if (error) {
      return this.databaseError(res, error);
    }

    return res.status(200).json({
      items: data ?? []
    });
  }

  /**
   * Validate and create a record for the signed-in user.
   */
  async create(req, res, resourceName) {
    const resource = this.resources[resourceName];
    const parsed = resource.validate(req.body);

    if (parsed.error) {
      return res.status(400).json({
        error: parsed.error
      });
    }

    const { data, error } = await req.db
      .from(resource.table)
      .insert({
        ...parsed.value,
        user_id: req.user.id
      })
      .select(resource.columns)
      .single();

    if (error) {
      return this.databaseError(res, error);
    }

    return res.status(201).json({
      item: data
    });
  }

  /**
   * Delete an owned record using its UUID.
   */
  async remove(req, res, resourceName) {
    const resource = this.resources[resourceName];
    const { id } = req.params;

    if (!UUID_PATTERN.test(id)) {
      return res.status(400).json({
        error: `Invalid ${resource.label.toLowerCase()} ID.`
      });
    }

    const { data, error } = await req.db
      .from(resource.table)
      .delete()
      .eq("id", id)
      .eq("user_id", req.user.id)
      .select("id");

    if (error) {
      return this.databaseError(res, error);
    }

    if (!data?.length) {
      return res.status(404).json({
        error: `${resource.label} not found.`
      });
    }

    return res.status(200).json({
      deleted: true
    });
  }

  /**
   * Retrieve the signed-in user's monthly budget.
   */
  async getBudget(req, res) {
    const { data, error } = await req.db
      .from(this.budgetTable)
      .select("monthly_limit")
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (error) {
      return this.databaseError(res, error);
    }

    return res.status(200).json({
      monthly_limit: data?.monthly_limit ?? null
    });
  }

  /**
   * Create or update the signed-in user's budget.
   */
  async saveBudget(req, res) {
    const parsed = budgetInput(req.body);

    if (parsed.error) {
      return res.status(400).json({
        error: parsed.error
      });
    }

    const { data, error } = await req.db
      .from(this.budgetTable)
      .upsert(
        {
          user_id: req.user.id,
          ...parsed.value
        },
        {
          onConflict: "user_id"
        }
      )
      .select("monthly_limit")
      .single();

    if (error) {
      return this.databaseError(res, error);
    }

    return res.status(200).json(data);
  }
}

// Controller instance.
const controller = new LaanDataController(RESOURCES);

/**
 * Register common CRUD routes for a resource.
 */
function registerResourceRoutes(path, resourceName) {
  router.get(
    path,
    asyncHandler((req, res) =>
      controller.getAll(req, res, resourceName)
    )
  );

  router.post(
    path,
    asyncHandler((req, res) =>
      controller.create(req, res, resourceName)
    )
  );

  router.delete(
    `${path}/:id`,
    asyncHandler((req, res) =>
      controller.remove(req, res, resourceName)
    )
  );
}

// Transaction and trip routes.
registerResourceRoutes("/transactions", "transactions");
registerResourceRoutes("/trips", "trips");

// Budget routes.
router.get(
  "/budget",
  asyncHandler((req, res) =>
    controller.getBudget(req, res)
  )
);

router.put(
  "/budget",
  asyncHandler((req, res) =>
    controller.saveBudget(req, res)
  )
);

module.exports = router;
