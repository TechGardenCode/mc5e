$execute if score $(holder) $(obj) matches $(val)..$(val) run scoreboard players add $test mc5e.test.pass 1
$execute unless score $(holder) $(obj) matches $(val)..$(val) run function mc5e:test/fail {msg:"$(msg)",obj:"$(obj)",holder:"$(holder)"}
