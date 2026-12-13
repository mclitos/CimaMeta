#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

const PRICE_SCALE: i128 = 10_000_000;
const SHARE_TTL_THRESHOLD: u32 = 100_000;
const SHARE_TTL_EXTEND_TO: u32 = 200_000;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Token,
    TotalAssets,
    TotalShares,
    Shares(Address),
}

/// A token-backed vault with proportional, 7-decimal shares.
#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    /// Initializes the vault with its administrator and Stellar Asset Contract.
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::TotalAssets, &0_i128);
        env.storage().instance().set(&DataKey::TotalShares, &0_i128);
    }

    /// Deposits tokens for `user` and returns the shares minted.
    pub fn deposit(env: Env, user: Address, amount: i128) -> i128 {
        user.require_auth();
        assert!(amount > 0, "amount must be positive");
        let total_assets = total_assets(&env);
        let total_shares = total_shares(&env);
        let minted = if total_shares == 0 {
            amount
        } else {
            amount
                .checked_mul(total_shares)
                .expect("share calculation overflow")
                / total_assets
        };
        assert!(minted > 0, "deposit would mint zero shares");
        let user_shares = shares_for(&env, &user)
            .checked_add(minted)
            .expect("user share balance overflow");
        let new_assets = total_assets
            .checked_add(amount)
            .expect("asset total overflow");
        let new_shares = total_shares
            .checked_add(minted)
            .expect("share total overflow");
        token::Client::new(&env, &token(&env)).transfer(
            &user,
            &env.current_contract_address(),
            &amount,
        );
        put_shares(&env, user, &user_shares);
        put(&env, DataKey::TotalAssets, &new_assets);
        put(&env, DataKey::TotalShares, &new_shares);
        minted
    }

    /// Burns `shares` belonging to `user` and transfers their asset value back.
    pub fn withdraw(env: Env, user: Address, shares: i128) {
        user.require_auth();
        assert!(shares > 0, "shares must be positive");
        let owned = shares_for(&env, &user);
        assert!(shares <= owned, "insufficient shares");
        let total_shares = total_shares(&env);
        let amount = shares
            .checked_mul(total_assets(&env))
            .expect("withdrawal calculation overflow")
            / total_shares;
        assert!(amount > 0, "withdrawal amount is zero");
        let new_owned = owned.checked_sub(shares).expect("share balance underflow");
        let new_total_shares = total_shares
            .checked_sub(shares)
            .expect("share total underflow");
        let new_total_assets = total_assets(&env)
            .checked_sub(amount)
            .expect("asset total underflow");
        put_shares(&env, user.clone(), &new_owned);
        put(&env, DataKey::TotalShares, &new_total_shares);
        put(&env, DataKey::TotalAssets, &new_total_assets);
        token::Client::new(&env, &token(&env)).transfer(
            &env.current_contract_address(),
            &user,
            &amount,
        );
    }

    /// Adds an absolute amount of admin tokens as yield; the vault must already have shares.
    pub fn accrue(env: Env, amount: i128) {
        let admin: Address = get(&env, DataKey::Admin);
        admin.require_auth();
        assert!(amount > 0, "amount must be positive");
        assert!(total_shares(&env) > 0, "cannot accrue to an empty vault");
        let updated_assets = total_assets(&env)
            .checked_add(amount)
            .expect("asset total overflow");
        token::Client::new(&env, &token(&env)).transfer(
            &admin,
            &env.current_contract_address(),
            &amount,
        );
        put(&env, DataKey::TotalAssets, &updated_assets);
    }

    /// Returns the share balance of `user`.
    pub fn shares(env: Env, user: Address) -> i128 {
        shares_for(&env, &user)
    }

    /// Returns the asset value represented by `user`'s shares, rounded down.
    pub fn withdrawal_value(env: Env, user: Address) -> i128 {
        let total_shares = total_shares(&env);
        if total_shares == 0 {
            return 0;
        }
        shares_for(&env, &user)
            .checked_mul(total_assets(&env))
            .expect("position calculation overflow")
            / total_shares
    }

    /// Returns the asset price per share scaled by 10^7 (1.00 is 10,000,000).
    pub fn price_per_share(env: Env) -> i128 {
        let total_shares = total_shares(&env);
        if total_shares == 0 {
            return PRICE_SCALE;
        }
        total_assets(&env)
            .checked_mul(PRICE_SCALE)
            .expect("share price overflow")
            / total_shares
    }
}

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: DataKey) -> T {
    env.storage()
        .instance()
        .get(&key)
        .expect("vault is not initialized")
}

fn put<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: DataKey, value: &T) {
    env.storage().instance().set(&key, value);
}

fn token(env: &Env) -> Address {
    get(env, DataKey::Token)
}

fn total_assets(env: &Env) -> i128 {
    get(env, DataKey::TotalAssets)
}

fn total_shares(env: &Env) -> i128 {
    get(env, DataKey::TotalShares)
}

fn shares_for(env: &Env, user: &Address) -> i128 {
    let key = DataKey::Shares(user.clone());
    let storage = env.storage().persistent();
    let shares = storage.get(&key).unwrap_or(0);
    if shares > 0 {
        storage.extend_ttl(&key, SHARE_TTL_THRESHOLD, SHARE_TTL_EXTEND_TO);
    }
    shares
}

fn put_shares(env: &Env, user: Address, shares: &i128) {
    let key = DataKey::Shares(user);
    let storage = env.storage().persistent();
    storage.set(&key, shares);
    storage.extend_ttl(&key, SHARE_TTL_THRESHOLD, SHARE_TTL_EXTEND_TO);
}
