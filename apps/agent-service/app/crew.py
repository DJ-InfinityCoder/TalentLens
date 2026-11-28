from typing import Any

from pydantic import BaseModel


def synthesize(name, tier, instruction, data, schema, runs):
    """Run the lead review in CrewAI with the same metered backend as the assessors."""
    from crewai import Agent, BaseLLM, Crew, Process, Task

    from app.judges import ask

    class StructuredModel(BaseLLM):
        def call(self, messages: object, *args: Any, **kwargs: Any) -> str:
            # The provider receives only the pinned evidence for this task.
            result: BaseModel = ask(name, tier, instruction, data, schema, runs)
            return "Final Answer: " + result.model_dump_json()

        def supports_function_calling(self) -> bool:
            return False

    lead = Agent(
        role="Lead reviewer",
        goal=instruction,
        backstory="Synthesize verified recruiting evidence for human review.",
        llm=StructuredModel(model="talentlens/structured"),
        allow_delegation=False,
        max_iter=1,
        verbose=False,
    )
    task = Task(
        description=instruction,
        expected_output="A JSON object matching the lead schema.",
        agent=lead,
    )
    result = Crew(
        agents=[lead],
        tasks=[task],
        process=Process.sequential,
        memory=False,
        verbose=False,
        cache=False,
    ).kickoff()
    return schema.model_validate_json(result.raw.removeprefix("Final Answer:").strip())
