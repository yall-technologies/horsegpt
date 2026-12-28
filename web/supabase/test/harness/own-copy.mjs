// A database test that has to save for real imports this first: the harness then works on its own copy of the database and drops it at the end.
// Only a flag, set before the harness is read: two files that both wait for a database would start side by side, not one after the other.
process.env.TEST_OWN_COPY = "1";
