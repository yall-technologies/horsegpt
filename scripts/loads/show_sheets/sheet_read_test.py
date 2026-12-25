#!/usr/bin/env python3
"""Every layout of a show sheet is read into the right columns; what can't be read for sure is said, not guessed.
Made-up horses and people. Usage: python3 sheet_read_test.py"""

import unittest

import sheet_read

REPORT = """
Show Name: Mock Nationals (1/04/2020)
Place   Horse                                        Rider                                   Owner

001 Mock Dressage 1B                                                       No Entries: 4

  1     MOCK SPARK                      A1-9904      ANN MOCK                                BEA MOCK
  0     MOCK DOT                        Q-79485      CAT MOCK                                D & E MOCK

Page 1 of 9                                                                Thursday, 1 April 2020
Ladies Mockdraft                                                           No Entries: 45
  2     MOCK INK                        Q-79038      ANN MOCK                                MOCK PERFORMANCE HORSES
"""
OFFICE = """
Event Name        46 Mock Colt 2 years        Judges Name: Ms. J Mock          Date: 25/09/2008
Placing           Horses Name                     Horse Rego        Owners Name               Rider/Handler
DNP
1                 Mock Spark                      Q-43014           Bea Mock                  Ann Mock
Eq2               Mock Dot                        A19904            Cat Mock                  Cat Mock
Event: 47 Mock Trail
PLACING      HORSES NAME IN FULL                         OWNERS NAME         RIDER/HANDLER
           1 Mock Spark                                  Bea Mock            Ann Mock
           2 Mock Ink Cat Mock                           Ann Mock
           3 Mock Dot                                    Mock Farm And CattleCat Mock
             3 in class
Event: 48 Youth Judging
HORSES NAME IN FULL
1                Dee Mock
"""
LISTED = """
        PLACINGS      1 Mock Dressage 1.2
#                DRAW Horse Name    #         Owner Name                 #          Exhibitor
    1          1    183 MOCK SPARK    A18595    Bea Mock    464591 Ann    Mock   464591
                                                         NO. IN CLASS                                   19
                      2 2 yr old Mock Trail
                 DRAW Horse Name    #         Owner Name                 #          Exhibitor
    2          1    430 MOCK DOT                 Cat Mock                              Cat         Mock
"""
SLIPPED = """
Event: 129 Mock Hack
    HORSES NAME IN FULL              OWNERS NAME               RIDER/HANDLER
1    Mock Spark                      Bea Mock                  Ann Mock
     Mock Dot                        Cat Mock                  Cat Mock
2    Mock Ink
"""
BACK = """
         45      Mock Colt
         #       Horses Name                         Owner                  Rider/Handler
1st      217     MOCK SPARK                          Bea Mock               Ann Mock
CH       217     MOCK SPARK                          Bea Mock               Ann Mock
                 1 in Class
AQHA       MOCK CAMPDRAFT
equal 2nd Mock Dot                 A1 9053   Cat          Mock             21       62      4           87
                            Timed Events Results 1-Apr-14
Barrel Race         1st     Mock Ink                   Q71760    Dee     Mock     17.45
Team Roping      1st     Mock Dot                   Q66410    Dee     Mock   Mock Ink   AX-304   Ann    Mock   -   19.78
"""
COLS = ("class_no", "class_name", "place", "horse", "reg_no", "owner", "rider")


def got(text, *cols):
    rows, unread = sheet_read.read(text)
    return [tuple(row.get(c) for c in cols or COLS) for row in rows], unread


class ReadTest(unittest.TestCase):
    def test_programme_report(self):
        rows, unread = got(REPORT)
        self.assertEqual(
            rows,
            [
                ("001", "Mock Dressage 1B", 1, "MOCK SPARK", "A1-9904", "BEA MOCK", "ANN MOCK"),
                ("001", "Mock Dressage 1B", 0, "MOCK DOT", "Q-79485", "D & E MOCK", "CAT MOCK"),
                (None, "Ladies Mockdraft", 2, "MOCK INK", "Q-79038", "MOCK PERFORMANCE HORSES", "ANN MOCK"),
            ],
        )
        self.assertEqual(unread, [])
        self.assertEqual(got(REPORT, "entries")[0], [(4,), (4,), (45,)])

    def test_office_sheet(self):
        rows, _ = got(OFFICE)
        self.assertEqual(
            rows,
            [
                ("46", "Mock Colt 2 years", 1, "Mock Spark", "Q-43014", "Bea Mock", "Ann Mock"),
                ("46", "Mock Colt 2 years", 2, "Mock Dot", "A1-9904", "Cat Mock", "Cat Mock"),
                ("47", "Mock Trail", 1, "Mock Spark", None, "Bea Mock", "Ann Mock"),
                ("47", "Mock Trail", 2, "Mock Ink", None, "Cat Mock", "Ann Mock"),
                ("47", "Mock Trail", 3, "Mock Dot", None, "Mock Farm And Cattle", "Cat Mock"),
                ("48", "Youth Judging", 1, None, None, None, "Dee Mock"),
            ],
        )

    def test_member_number_list(self):
        rows, _ = got(LISTED)
        self.assertEqual(
            rows,
            [
                ("1", "Mock Dressage 1.2", 1, "MOCK SPARK", "A1-8595", "Bea Mock", "Ann Mock"),
                ("2", "2 yr old Mock Trail", 1, "MOCK DOT", None, "Cat Mock", "Cat Mock"),
            ],
        )

    def test_places_that_slipped_are_left_out(self):
        rows, _ = got(SLIPPED, "horse", "place", "rider")
        self.assertEqual(
            rows, [("Mock Spark", None, "Ann Mock"), ("Mock Dot", None, "Cat Mock"), ("Mock Ink", None, None)]
        )

    def test_cattle_and_timed_classes(self):
        rows, _ = got(BACK, "class_name", "place", "place_raw", "horse", "reg_no", "rider", "score", "time_sec")
        self.assertEqual(
            rows,
            [
                ("Mock Colt", 1, "1st", "MOCK SPARK", None, "Ann Mock", None, None),
                ("Mock Colt", None, "CH", "MOCK SPARK", None, "Ann Mock", None, None),
                ("Mock Campdraft", 2, "equal 2nd", "Mock Dot", "A1-9053", "Cat Mock", 87.0, None),
                ("Barrel Race", 1, "1st", "Mock Ink", "Q-71760", "Dee Mock", None, 17.45),
                ("Team Roping", 1, "1st", "Mock Dot", "Q-66410", "Dee Mock", None, 19.78),
                ("Team Roping", 1, "1st", "Mock Ink", "AX-304", "Ann Mock", None, 19.78),
            ],
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
