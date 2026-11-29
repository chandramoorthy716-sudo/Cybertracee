'use strict';

const readline = require('readline');
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

async function main() {
  const argPassword = process.argv[2];

  if (argPassword) {
    if (argPassword.length < 8) {
      console.error('Error: Admin password should be at least 8 characters long.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(argPassword, SALT_ROUNDS);
    console.log(hash);
    return;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.question('Enter admin password to hash (min 8 chars): ', async (password) => {
    rl.close();
    if (!password || password.length < 8) {
      console.error('Error: Admin password must be at least 8 characters long.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    console.log('\nAdd this to your .env file as ADMIN_PASSWORD_HASH:\n');
    console.log(`ADMIN_PASSWORD_HASH=${hash}`);
  });
}

main().catch((err) => {
  console.error('Failed to hash password:', err.message);
  process.exit(1);
});
