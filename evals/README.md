# The answer test

- `questions/sample.jsonl`: made-up questions about made-up TEST data. They check the machinery. They never count for launch.
- `questions/real.jsonl`: the launch test. 100 questions written from real results, each with the source noted.
- `results/`: one folder per run with `results.json`, `scorecard.md` and `grading.csv`. `history.jsonl` keeps every scorecard.
- `locks.json`: questions that once failed and were fixed. They must keep passing.

## Run it
```
npm run evals -- --set sample --dry     # plumbing only, no AI, free
npm run evals -- --set sample           # with the model in .env.local
npm run evals -- --set real             # the launch test
```

## Grade it
Open the newest `grading.csv` in Numbers or Google Sheets. For each row write `correct`, `partial` or `wrong` in **grade** and your name in **grader**. A grade without a name doesn't count. Then:
```
npm run evals -- --set real --grades path/to/grading.csv
```
