// Contas da equipe: configurar a oficina (primeira vez), adicionar, remover e trocar senha.
// Contas são criadas já confirmadas, sem e-mail: o Supabase gratuito só envia e-mail para a equipe do projeto.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => reply({ error: message }, status);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function accountProblem(name?: string, email?: string, password?: string) {
  if (!name?.trim()) return 'Informe o nome.';
  if (!EMAIL.test((email ?? '').trim())) return 'E-mail inválido.';
  if ((password ?? '').length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
  return null;
}

async function createUser(name: string, email: string, password: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password,
    email_confirm: true,
    user_metadata: { name: name.trim() },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw new Error('Já existe uma conta com esse e-mail.');
    throw new Error(error.message);
  }
  return data.user;
}

async function shopCount() {
  const { count, error } = await admin.from('shops').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

// Quem está chamando, a partir do login dele.
async function caller(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: member } = await admin
    .from('shop_members')
    .select('shop_id, role')
    .eq('user_id', data.user.id)
    .maybeSingle();
  return member ? { userId: data.user.id, shopId: member.shop_id as number, role: member.role as string } : null;
}

async function memberOf(shopId: number, userId: string) {
  const { data } = await admin
    .from('shop_members')
    .select('user_id, role')
    .eq('shop_id', shopId)
    .eq('user_id', userId)
    .maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Método não permitido.', 405);

  let body: Record<string, string>;
  try {
    body = await req.json();
  } catch {
    return fail('Pedido inválido.');
  }

  try {
    if (body.action === 'status') {
      return reply({ configured: (await shopCount()) > 0 });
    }

    if (body.action === 'setup') {
      const problem = accountProblem(body.name, body.email, body.password) ??
        (!body.shopName?.trim() ? 'Informe o nome da oficina.' : null);
      if (problem) return fail(problem);
      if ((await shopCount()) > 0) return fail('A oficina já foi configurada. Entre com sua conta.', 409);

      const user = await createUser(body.name, body.email, body.password);
      const { data: shop, error } = await admin.from('shops').insert({ name: body.shopName.trim() }).select('id').single();
      if (error) {
        await admin.auth.admin.deleteUser(user.id);
        return fail('A oficina já foi configurada. Entre com sua conta.', 409);
      }
      const { error: memberError } = await admin.from('shop_members').insert({
        shop_id: shop.id,
        user_id: user.id,
        name: body.name.trim(),
        email: user.email,
        role: 'owner',
      });
      if (memberError) {
        await admin.from('shops').delete().eq('id', shop.id);
        await admin.auth.admin.deleteUser(user.id);
        throw memberError;
      }
      return reply({ ok: true });
    }

    const me = await caller(req);
    if (!me) return fail('Entre com sua conta de novo.', 401);
    if (me.role !== 'owner') return fail('Só o dono da oficina pode fazer isso.', 403);

    if (body.action === 'add') {
      const problem = accountProblem(body.name, body.email, body.password);
      if (problem) return fail(problem);
      const user = await createUser(body.name, body.email, body.password);
      const { error } = await admin.from('shop_members').insert({
        shop_id: me.shopId,
        user_id: user.id,
        name: body.name.trim(),
        email: user.email,
        role: 'member',
      });
      if (error) {
        await admin.auth.admin.deleteUser(user.id);
        throw error;
      }
      return reply({ ok: true });
    }

    // Conta do tablet do armário: uma por oficina, com senha sorteada que ninguém precisa digitar.
    // Pedir de novo (tablet novo) sorteia outra senha para a mesma conta.
    if (body.action === 'cabinet') {
      const password = crypto.randomUUID();
      const { data: existing, error: findError } = await admin
        .from('shop_members')
        .select('user_id, email')
        .eq('shop_id', me.shopId)
        .eq('role', 'cabinet')
        .maybeSingle();
      if (findError) throw findError;
      if (existing) {
        const { error } = await admin.auth.admin.updateUserById(existing.user_id, { password });
        if (error) throw error;
        return reply({ email: existing.email, password });
      }
      const user = await createUser('Armário', `armario-${crypto.randomUUID().slice(0, 8)}@example.com`, password);
      const { error } = await admin.from('shop_members').insert({
        shop_id: me.shopId,
        user_id: user.id,
        name: 'Armário',
        email: user.email,
        role: 'cabinet',
      });
      if (error) {
        await admin.auth.admin.deleteUser(user.id);
        throw error;
      }
      return reply({ email: user.email, password });
    }

    if (body.action === 'password') {
      if ((body.password ?? '').length < 6) return fail('A senha precisa ter pelo menos 6 caracteres.');
      if (!(await memberOf(me.shopId, body.userId))) return fail('Pessoa não encontrada na oficina.', 404);
      const { error } = await admin.auth.admin.updateUserById(body.userId, { password: body.password });
      if (error) throw error;
      return reply({ ok: true });
    }

    if (body.action === 'remove') {
      if (body.userId === me.userId) return fail('Você não pode remover a si mesmo.');
      const target = await memberOf(me.shopId, body.userId);
      if (!target) return fail('Pessoa não encontrada na oficina.', 404);
      if (target.role === 'owner') return fail('Não dá para remover o dono.');
      const { error } = await admin.auth.admin.deleteUser(body.userId);
      if (error) throw error;
      return reply({ ok: true });
    }

    return fail('Ação desconhecida.');
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro inesperado.';
    return fail(message, 500);
  }
});
