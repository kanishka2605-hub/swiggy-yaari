import express from "express";
import { randomBytes } from 'node:crypto'
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import cors from "cors";

const supabaseUrl = process.env.SUPABASE_URL
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error('Supabase settings are missing from server/.env')
}

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

const app = express()
app.use(cors({ origin: "http://localhost:5173" }));
const PORT = 3001

app.use(express.json())

async function requireAuth(request, response, next) {
  const authorization = request.get('authorization')

  if (!authorization?.startsWith('Bearer ')) {
    return response.status(401).json({ error: 'Sign-in required' })
  }

  const token = authorization.slice('Bearer '.length)
  const { data, error } = await supabase.auth.getUser(token)

  if (error || !data.user?.email) {
    return response.status(401).json({ error: 'Invalid or expired sign-in' })
  }

  request.authUser = data.user
  next()
}

app.post('/api/me', requireAuth, async (request, response) => {
  const email = request.authUser.email
  const fullName = String(
    request.body.fullName ||
    request.authUser.user_metadata?.full_name ||
    ''
  ).trim()

  if (!request.authUser.email_confirmed_at) {
    return response.status(403).json({ error: 'Confirm your email first' })
  }

  if (!fullName) {
    return response.status(400).json({ error: 'Full name is required' })
  }

  const { data: existingProfile, error: lookupError } = await supabase
    .from('users')
    .select('id, full_name, email, college_id, is_student_verified, verified_at')
    .eq('email', email)
    .maybeSingle()

  if (lookupError) {
    console.error('Could not look up profile:', lookupError.message)
    return response.status(500).json({ error: 'Could not look up profile' })
  }

  if (existingProfile) {
    return response.json(existingProfile)
  }

  const { data: profile, error } = await supabase
    .from('users')
    .insert({ full_name: fullName, email })
    .select('id, full_name, email, college_id, is_student_verified, verified_at')
    .single()

  if (error) {
    console.error('Could not create profile:', error.message)
    return response.status(500).json({ error: 'Could not create profile' })
  }

  response.status(201).json(profile)
})

app.get('/api/me', requireAuth, async (request, response) => {
  const { data: profile, error } = await supabase
    .from('users')
    .select('id, full_name, email, college_id, is_student_verified, verified_at')
    .eq('email', request.authUser.email)
    .maybeSingle()

  if (error) {
    console.error('Could not load profile:', error.message)
    return response.status(500).json({ error: 'Could not load profile' })
  }

  if (!profile) {
    return response.status(404).json({ error: 'Profile not found; create it first' })
  }

  response.json(profile)
})

const restaurants = [
  {
    id: 'campus-cafe',
    name: 'Campus Cafe',
    area: 'Near campus',
    studentRating: 4.5,
    menu: [
      { id: 'veg-roll', name: 'Veg roll', priceRupees: 90 },
      { id: 'paneer-wrap', name: 'Paneer wrap', priceRupees: 140 },
    ],
  },
  {
    id: 'noodle-corner',
    name: 'Noodle Corner',
    area: 'Near campus',
    studentRating: 4.2,
    menu: [
      { id: 'veg-noodles', name: 'Veg noodles', priceRupees: 120 },
      { id: 'paneer-wrap', name: 'Paneer wrap', priceRupees: 155 },
    ],
  },
]

const partyOrders = new Map()


app.get('/api/health', (request, response)=>{
    response.json({
        status: "ok",
        message: "Yaari backend is running",
    })
})
app.get('/api/plans', async (request, response) => {
  const { data, error } = await supabase
    .from('plans')
    .select(
      'id, name, price_inr, duration_months, discount_percent, min_order_inr, monthly_discount_cap_inr, points_multiplier, has_dining_discount, has_party_mode, has_top5'
    )
    .order('id', { ascending: true })

  if (error) {
    console.error('Could not load plans:', error.message)
    return response.status(500).json({ error: 'Could not load plans' })
  }

  response.json(data)
})


app.get('/api/restaurants', async (request, response) => {
  const { data, error } = await supabase
    .from('restaurants')
    .select(
      'id, name, cuisine, address, college_id, distance_km, student_pick, top5_rank, takes_table_booking, party_friendly, restaurant_share_percent'
    )
    .order('name', { ascending: true })

  if (error) {
    console.error('Could not load restaurants:', error.message)
    return response.status(500).json({ error: 'Could not load restaurants' })
  }

  response.json(data)
})

app.get('/api/restaurants/:restaurantId/menu', async (request, response) => {
  const restaurantId = Number(request.params.restaurantId)

  if (!Number.isInteger(restaurantId) || restaurantId < 1) {
    return response.status(400).json({ error: 'Invalid restaurant ID' })
  }

  const { data, error } = await supabase
    .from('menu_items')
    .select('id, restaurant_id, name, category, price_inr, is_veg')
    .eq('restaurant_id', restaurantId)
    .order('name', { ascending: true })

  if (error) {
    console.error('Could not load menu:', error.message)
    return response.status(500).json({ error: 'Could not load menu' })
  }

  response.json(data)
})

app.get('/api/compare', async (request, response) => {
  const itemIds = String(request.query.itemIds || '')
    .split(',')
    .map((id) => Number(id.trim()))

  if (
    itemIds.length < 2 ||
    itemIds.length > 3 ||
    itemIds.some((id) => !Number.isInteger(id) || id < 1) ||
    new Set(itemIds).size !== itemIds.length
  ) {
    return response.status(400).json({
      error: 'Provide two or three different menu item IDs',
    })
  }

  const { data: items, error: itemsError } = await supabase
    .from('menu_items')
    .select('id, restaurant_id, name, category, price_inr')
    .in('id', itemIds)

  if (itemsError) {
    console.error('Could not compare menu items:', itemsError.message)
    return response.status(500).json({ error: 'Could not compare menu items' })
  }

  if (items.length !== itemIds.length) {
    return response.status(404).json({ error: 'One or more menu items were not found' })
  }

  const restaurantIds = [...new Set(items.map((item) => item.restaurant_id))]
  const { data: restaurantRows, error: restaurantsError } = await supabase
    .from('restaurants')
    .select('id, name')
    .in('id', restaurantIds)

  if (restaurantsError) {
    console.error('Could not load restaurant names:', restaurantsError.message)
    return response.status(500).json({ error: 'Could not load restaurant names' })
  }

  const namesById = new Map(restaurantRows.map((restaurant) => [restaurant.id, restaurant.name]))

  const comparisons = items
    .map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      restaurantName: namesById.get(item.restaurant_id),
      priceInr: item.price_inr,
    }))
    .sort((a, b) => a.priceInr - b.priceInr)

  response.json({
    comparisons,
    bestValueTip: `${comparisons[0].name} at ${comparisons[0].restaurantName} has the lowest listed price.`,
  })
})

app.post('/api/party-orders', (request, response) => {
  const { hostName, restaurantId } = request.body

  const restaurant = restaurants.find((item) => item.id === restaurantId)

  if (!restaurant) {
    return response.status(404).json({ error: 'Restaurant not found' })
  }

  const code = randomBytes(3).toString('hex').toUpperCase()
  const hostToken = randomBytes(24).toString('hex')
  const order = {
    code,
    restaurantId,
    restaurantName: restaurant.name,
    hostName: hostName || 'Host',
    hostToken,
    status: 'open',
    members: [{ id: 'host', name: hostName || 'Host', items: [] }],
  }

  partyOrders.set(code, order)

  response.status(201).json({
    code,
    restaurantName: restaurant.name,
    status: order.status,
    hostToken,
  })
})

app.post('/api/party-orders/:code/join', (request, response) => {
  const code = request.params.code.toUpperCase()
  const order = partyOrders.get(code)

  if (!order) {
    return response.status(404).json({ error: 'Party order not found' })
  }

  if (order.status !== 'open') {
    return response.status(409).json({ error: 'This order is closed' })
  }

  const name = String(request.body.name || '').trim()

  if (!name) {
    return response.status(400).json({ error: 'Please enter your name' })
  }

  const member = {
    id: randomBytes(4).toString('hex'),
    name: name.slice(0, 30),
    items: [],
  }

  order.members.push(member)

  response.status(201).json({
    code: order.code,
    restaurantName: order.restaurantName,
    member,
    status: order.status,
  })
})

app.post('/api/party-orders/:code/items', (request, response) => {
  const code = request.params.code.toUpperCase()
  const order = partyOrders.get(code)

  if (!order) {
    return response.status(404).json({ error: 'Party order not found' })
  }

  if (order.status !== 'open') {
    return response.status(409).json({ error: 'This order is closed' })
  }

  const { memberId, itemId } = request.body
  const member = order.members.find((item) => item.id === memberId)
  const restaurant = restaurants.find((item) => item.id === order.restaurantId)
  const menuItem = restaurant.menu.find((item) => item.id === itemId)

  if (!member || !menuItem) {
    return response.status(400).json({ error: 'Member or menu item not found' })
  }

  member.items.push(menuItem)

  response.status(201).json({
    message: 'Item added',
    member: {
      id: member.id,
      name: member.name,
      item: menuItem,
    },
  })
})

app.get('/api/party-orders/:code/host', (request, response) => {
  const code = request.params.code.toUpperCase()
  const order = partyOrders.get(code)

  if (!order) {
    return response.status(404).json({ error: 'Party order not found' })
  }

  const providedToken = request.get('x-host-token')

  if (providedToken !== order.hostToken) {
    return response.status(403).json({ error: 'Host access required' })
  }

  const { hostToken, ...hostView } = order

const members = order.members.map((member) => {
  const subtotalRupees = member.items.reduce(
    (sum, item) => sum + item.priceRupees,
    0
  )

  return { ...member, subtotalRupees }
})

const totalRupees = members.reduce(
  (sum, member) => sum + member.subtotalRupees,
  0
)

response.json({
  ...hostView,
  members,
  totalRupees,
})
})

app.post('/api/party-orders/:code/close', (request, response) => {
  const code = request.params.code.toUpperCase()
  const order = partyOrders.get(code)

  if (!order) {
    return response.status(404).json({ error: 'Party order not found' })
  }

  const providedToken = request.get('x-host-token')

  if (providedToken !== order.hostToken) {
    return response.status(403).json({ error: 'Host access required' })
  }

  if (order.status !== 'open') {
    return response.status(409).json({ error: 'This order is already closed' })
  }

  order.status = 'closed'

  response.json({
    code: order.code,
    status: order.status,
    message: 'Party order closed',
  })
})

app.post("/api/parties", requireAuth, async (req, res) => {
  try {
    const { restaurantId } = req.body;

    if (!restaurantId) {
      return res.status(400).json({ error: "restaurantId is required" });
    }

    // Find the signed-in user in your public users table.
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", req.authUser.email)
      .single();

    if (userError || !user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    // Make sure the restaurant exists.
    const { data: restaurant, error: restaurantError } = await supabase
      .from("restaurants")
      .select("id, name")
      .eq("id", restaurantId)
      .single();

    if (restaurantError || !restaurant) {
      return res.status(404).json({ error: "Restaurant not found" });
    }

    const shareCode = randomBytes(3).toString("hex").toUpperCase();

    // Create the party.
    const { data: party, error: partyError } = await supabase
      .from("parties")
      .insert({
        host_user_id: user.id,
        restaurant_id: restaurant.id,
        share_code: shareCode,
        status: "open",
        prices_hidden_from_guests: true,
      })
      .select("id, share_code, status, restaurant_id")
      .single();

    if (partyError) {
      console.error("Create party error:", partyError);
      return res.status(500).json({ error: "Could not create party" });
    }

    // Create its unfinished order. The host can place it later.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        user_id: user.id,
        restaurant_id: restaurant.id,
        party_id: party.id,
        order_type: "party",
        subtotal_inr: 0,
        discount_inr: 0,
        delivery_fee_inr: 0,
        total_inr: 0,
        status: "draft",
      })
      .select("id, status")
      .single();

    if (orderError) {
      console.error("Create party order error:", orderError);
      return res.status(500).json({
        error: "Party was created, but its order could not be created",
      });
    }

    // Add the host as the first party member.
    const { error: memberError } = await supabase
      .from("party_members")
      .insert({
        party_id: party.id,
        user_id: user.id,
      });

    if (memberError) {
      console.error("Add host to party error:", memberError);
      return res.status(500).json({
        error: "Party was created, but the host could not be added as a member",
      });
    }

    return res.status(201).json({
      party,
      order,
      restaurantName: restaurant.name,
    });
  } catch (error) {
    console.error("Create party error:", error);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

app.post("/api/parties/:shareCode/join", requireAuth, async (req, res) => {
  try {
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", req.authUser.email)
      .single();

    if (userError || !user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    const { data: party, error: partyError } = await supabase
      .from("parties")
      .select("id, restaurant_id, status")
      .eq("share_code", req.params.shareCode.toUpperCase())
      .single();

    if (partyError || !party) {
      return res.status(404).json({ error: "Party not found" });
    }

    if (party.status !== "open") {
      return res.status(400).json({ error: "This party is closed" });
    }

    const { error: memberError } = await supabase
      .from("party_members")
      .insert({
        party_id: party.id,
        user_id: user.id,
      });

    if (memberError) {
      // A duplicate membership usually means this user already joined.
      if (memberError.code === "23505") {
        return res.status(409).json({ error: "You already joined this party" });
      }

      console.error("Join party error:", memberError);
      return res.status(500).json({ error: "Could not join party" });
    }

    return res.json({
      message: "Joined party",
      partyId: party.id,
      restaurantId: party.restaurant_id,
    });
  } catch (error) {
    console.error("Join party error:", error);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

app.post("/api/parties/:shareCode/items", requireAuth, async (req, res) => {
  try {
    const { menuItemId, quantity } = req.body;
    const itemQuantity = Number(quantity);

    if (!menuItemId || !Number.isInteger(itemQuantity) || itemQuantity < 1) {
      return res.status(400).json({
        error: "menuItemId and a positive whole-number quantity are required",
      });
    }

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", req.authUser.email)
      .single();

    if (userError || !user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    const { data: party, error: partyError } = await supabase
      .from("parties")
      .select("id, restaurant_id, status")
      .eq("share_code", req.params.shareCode.toUpperCase())
      .single();

    if (partyError || !party) {
      return res.status(404).json({ error: "Party not found" });
    }

    if (party.status !== "open") {
      return res.status(400).json({ error: "This party is closed" });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("party_members")
      .select("party_id")
      .eq("party_id", party.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError || !membership) {
      return res.status(403).json({ error: "Join the party before adding items" });
    }

    const { data: menuItem, error: menuItemError } = await supabase
      .from("menu_items")
      .select("id, restaurant_id, name, price_inr")
      .eq("id", menuItemId)
      .single();

    if (menuItemError || !menuItem) {
      return res.status(404).json({ error: "Menu item not found" });
    }

    if (menuItem.restaurant_id !== party.restaurant_id) {
      return res.status(400).json({
        error: "Choose an item from this party's restaurant",
      });
    }

    const { data: partyOrder, error: orderError } = await supabase
      .from("orders")
      .select("id")
      .eq("party_id", party.id)
      .eq("status", "draft")
      .single();

    if (orderError || !partyOrder) {
      return res.status(404).json({ error: "Open party order not found" });
    }

    const { error: itemError } = await supabase
      .from("order_items")
      .insert({
        order_id: partyOrder.id,
        menu_item_id: menuItem.id,
        added_by_user_id: user.id,
        quantity: itemQuantity,
        unit_price_inr: menuItem.price_inr,
      });

    if (itemError) {
      console.error("Add party item error:", itemError);
      return res.status(500).json({ error: "Could not add item" });
    }

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("quantity, unit_price_inr")
      .eq("order_id", partyOrder.id);

    if (itemsError) {
      console.error("Read party items error:", itemsError);
      return res.status(500).json({ error: "Item was added, but total could not be updated" });
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.quantity * item.unit_price_inr,
      0
    );

    const { error: updateError } = await supabase
      .from("orders")
      .update({
        subtotal_inr: subtotal,
        total_inr: subtotal,
      })
      .eq("id", partyOrder.id);

    if (updateError) {
      console.error("Update party total error:", updateError);
      return res.status(500).json({ error: "Item was added, but total could not be updated" });
    }

    return res.status(201).json({
      message: "Item added",
      itemName: menuItem.name,
      quantity: itemQuantity,
      subtotalRupees: subtotal,
    });
  } catch (error) {
    console.error("Add party item error:", error);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

app.get("/api/parties/:shareCode", requireAuth, async (req, res) => {
  try {
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", req.authUser.email)
      .single();

    if (userError || !user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    const { data: party, error: partyError } = await supabase
      .from("parties")
      .select("id, host_user_id, restaurant_id, share_code, status, prices_hidden_from_guests")
      .eq("share_code", req.params.shareCode.toUpperCase())
      .single();

    if (partyError || !party) {
      return res.status(404).json({ error: "Party not found" });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("party_members")
      .select("party_id")
      .eq("party_id", party.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError || !membership) {
      return res.status(403).json({ error: "Join this party to view it" });
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, status, subtotal_inr")
      .eq("party_id", party.id)
      .single();

    if (orderError || !order) {
      return res.status(404).json({ error: "Party order not found" });
    }

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("quantity, unit_price_inr, menu_items(name)")
      .eq("order_id", order.id);

    if (itemsError) {
      console.error("Load party items error:", itemsError);
      return res.status(500).json({ error: "Could not load party items" });
    }

    const isHost = party.host_user_id === user.id;

    const visibleItems = items.map((item) => ({
      name: item.menu_items.name,
      quantity: item.quantity,
      ...(isHost || !party.prices_hidden_from_guests
        ? { unitPriceRupees: item.unit_price_inr }
        : {}),
    }));

    return res.json({
      shareCode: party.share_code,
      restaurantId: party.restaurant_id,
      status: party.status,
      items: visibleItems,
      ...(isHost ? { subtotalRupees: order.subtotal_inr } : {}),
    });
  } catch (error) {
    console.error("Load party error:", error);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

app.post("/api/parties/:shareCode/close", requireAuth, async (req, res) => {
  try {
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", req.authUser.email)
      .single();

    if (userError || !user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    const { data: party, error: partyError } = await supabase
      .from("parties")
      .select("id, host_user_id, status")
      .eq("share_code", req.params.shareCode.toUpperCase())
      .single();

    if (partyError || !party) {
      return res.status(404).json({ error: "Party not found" });
    }

    if (party.host_user_id !== user.id) {
      return res.status(403).json({ error: "Only the host can close this party" });
    }

    if (party.status !== "open") {
      return res.status(400).json({ error: "This party is already closed" });
    }

    const { data: closedParty, error: updateError } = await supabase
      .from("parties")
      .update({
        status: "closed",
        closed_at: new Date().toISOString(),
      })
      .eq("id", party.id)
      .select("id, share_code, status, closed_at")
      .single();

    if (updateError) {
      console.error("Close party error:", updateError);
      return res.status(500).json({ error: "Could not close party" });
    }

    return res.json({
      message: "Party cart closed",
      party: closedParty,
    });
  } catch (error) {
    console.error("Close party error:", error);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

app.post("/api/student-verification", requireAuth, async (req, res) => {
  try {
    const authUser = req.authUser;

    if (!authUser.email || !authUser.email_confirmed_at) {
      return res.status(403).json({
        error: "Confirm your email first",
      });
    }

    const email = authUser.email.toLowerCase();
    const domain = email.split("@")[1];

    const { data: colleges, error: collegeError } = await supabase
      .from("colleges")
      .select("id, email_domain");

    if (collegeError) {
  console.error("College lookup error:", collegeError);
  return res.status(500).json({
    error: "Could not check college",
  });
}

    const college = colleges.find(
      (c) => c.email_domain?.toLowerCase().replace(/^@/, "") === domain
    );

    if (!college) {
      return res.status(403).json({
        error: "This email does not belong to a listed college",
      });
    }

    const { data: profile, error: profileError } = await supabase
      .from("users")
      .update({
        college_id: college.id,
        is_student_verified: true,
        verified_at: new Date().toISOString(),
      })
      .eq("email", email)
      .select("id, college_id, is_student_verified, verified_at")
      .maybeSingle();

    if (profileError) {
  console.error("Profile update error:", profileError);
  return res.status(500).json({ error: "Could not update profile" });
}

    if (!profile) {
      return res.status(404).json({ error: "Create your user profile first" });
    }

    return res.json({ message: "Student verified", profile });
  } catch (error) {
    console.error("Student verification error:", error);
    return res.status(500).json({ error: "Verification failed" });
  }
});

app.get('/api/checkout-context', requireAuth, async (req, res) => {
  try {
    console.log('Checkout context reached')
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, is_student_verified')
      .eq('email', req.authUser.email.toLowerCase())
      .maybeSingle()

    if (profileError) throw profileError

    if (!profile) {
      return res.status(404).json({
        error: 'Profile not found'
      })
    }

    const { data: plan, error: planError } = await supabase
      .from('active_plans')
      .select('*')
      .eq('user_id', profile.id)
      .maybeSingle()

    if (planError) throw planError

    const now = new Date()
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    ).toISOString()

    const { data: usage, error: usageError } = await supabase
      .from('monthly_discount_used')
      .select('discount_used_inr')
      .eq('user_id', profile.id)
      .eq('month', monthStart)
      .maybeSingle()

    if (usageError) throw usageError

    return res.json({
      isStudentVerified: profile.is_student_verified === true,
      activePlan: plan || null,
      usedMonthlyDiscount: Number(usage?.discount_used_inr || 0)
    })
  } catch (error) {
    console.error('Checkout context error:', error)

    return res.status(500).json({
      error: 'Could not load checkout information'
    })
  }
})

app.post('/api/demo-subscriptions', requireAuth, async (req, res) => {
  if (
    process.env.DEMO_PAYMENTS_ENABLED !== 'true' ||
    process.env.NODE_ENV === 'production'
  ) {
    return res.status(403).json({ error: 'Demo payments disabled' })
  }

  const planId = Number(req.body.planId)

  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ error: 'Invalid plan' })
  }

  try {
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, is_student_verified')
      .eq('email', req.authUser.email.toLowerCase())
      .maybeSingle()

    if (userError) throw userError

    if (!user?.is_student_verified) {
      return res.status(403).json({ error: 'Verify your student account first' })
    }

    const { data: plan, error: planError } = await supabase
      .from('plans')
      .select('id, name, price_inr, duration_months')
      .eq('id', planId)
      .maybeSingle()

    if (planError) throw planError
    if (!plan) {
      return res.status(404).json({ error: 'Plan not found' })
    }

    const today = new Date().toISOString().slice(0, 10)

    const { data: existing, error: existingError } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gte('end_date', today)
      .limit(1)
      .maybeSingle()

    if (existingError) throw existingError

    if (existing) {
      return res.status(409).json({ error: 'You already have an active plan' })
    }

    const start = new Date(`${today}T00:00:00Z`)
    const end = new Date(start)
    end.setUTCDate(1)
    end.setUTCMonth(end.getUTCMonth() + plan.duration_months)

    const lastDay = new Date(end)
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0)
    end.setUTCDate(Math.min(start.getUTCDate(), lastDay.getUTCDate()))

    const { data: subscription, error: insertError } = await supabase
      .from('subscriptions')
      .insert({
        user_id: user.id,
        plan_id: plan.id,
        start_date: today,
        end_date: end.toISOString().slice(0, 10),
        price_paid_inr: plan.price_inr,
        status: 'active'
      })
      .select()
      .single()

    if (insertError) throw insertError

    return res.status(201).json({ subscription, demo: true })
  } catch (error) {
    console.error('Demo subscription error:', error.message)
    return res.status(500).json({ error: 'Could not activate demo subscription' })
  }
})

app.post('/api/checkout-quote', requireAuth, async (req, res) => {
  try {
    const items = req.body.items

    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 100 ||
      items.some(item =>
        !Number.isSafeInteger(item.id) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      )
    ) {
      return res.status(400).json({ error: 'Invalid cart items' })
    }

    const ids = items.map(item => item.id)

    if (new Set(ids).size !== ids.length) {
      return res.status(400).json({ error: 'Duplicate cart items' })
    }

    const { data: menu, error: menuError } = await supabase
      .from('menu_items')
      .select('id, restaurant_id, price_inr')
      .in('id', ids)

    if (menuError) throw menuError

    if (menu.length !== items.length) {
      return res.status(400).json({ error: 'Menu item not found' })
    }

    if (new Set(menu.map(item => item.restaurant_id)).size !== 1) {
      return res.status(400).json({
        error: 'Order from one restaurant at a time'
      })
    }

    const subtotal = items.reduce((sum, item) => {
      const menuItem = menu.find(m => Number(m.id) === item.id)
      return sum + menuItem.price_inr * item.quantity
    }, 0)

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, is_student_verified')
      .eq('email', req.authUser.email.toLowerCase())
      .maybeSingle()

    if (userError) throw userError

    if (!user) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    let discount = 0

    if (user.is_student_verified) {
      const { data: plan, error: planError } = await supabase
        .from('active_plans')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()

      if (planError) throw planError

      if (plan && subtotal > plan.min_order_inr) {
        const now = new Date()
        const monthStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
        ).toISOString()

        const { data: usage, error: usageError } = await supabase
          .from('monthly_discount_used')
          .select('discount_used_inr')
          .eq('user_id', user.id)
          .eq('month', monthStart)
          .maybeSingle()

        if (usageError) throw usageError

        const remaining = Math.max(
          0,
          plan.monthly_discount_cap_inr -
            Number(usage?.discount_used_inr || 0)
        )

        discount = Math.min(
          Math.round(subtotal * plan.discount_percent / 100),
          remaining
        )
      }
    }

    return res.json({
      subtotal,
      discount,
      estimatedTotal: subtotal - discount
    })
  } catch (error) {
    console.error('Checkout quote error:', error)
    return res.status(500).json({
      error: 'Could not calculate checkout quote'
    })
  }
})

app.post('/api/demo-orders', requireAuth, async (req, res) => {
  if (
    process.env.DEMO_PAYMENTS_ENABLED !== 'true' ||
    process.env.NODE_ENV === 'production'
  ) {
    return res.status(403).json({ error: 'Demo orders disabled' })
  }

  try {
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('email', req.authUser.email.toLowerCase())
      .maybeSingle()

    if (userError) throw userError

    if (!user) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    const { data: order, error } = await supabase.rpc(
      'place_demo_delivery_order',
      {
        p_user_id: user.id,
        p_items: req.body?.items
      }
    )

    if (error) throw error

    return res.status(201).json(order)
  } catch (error) {
    console.error('Demo order error:', error)

    return res.status(error.code === 'P0001' ? 400 : 500).json({
      error: error.code === 'P0001'
        ? error.message
        : 'Could not confirm demo order'
    })
  }
})

app.listen(PORT, ()=>{
    console.log(`Backend is running at http://localhost:${PORT}`)
})