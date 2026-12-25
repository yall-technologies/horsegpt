"""When each timed job starts, in UTC, as minute hour day month weekday (0 is Sunday). The clock workflow reads this."""

TIMES = {
    "data-pulls.yml": "17 * * * *",  # results sites that are due
    "db-backup.yml": "0 6 * * *",  # the Mac Studio backup, then the copy in Drive
    "three-way-match.yml": "17 13 * * *",  # main, live and the database list
    "answer-test.yml": "0 14 * * 1",  # the 100 questions
}
