import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";

describe("Button", () => {
  it("fires one action per click", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<Button onClick={action}>Save</Button>);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("does nothing while disabled", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(
      <Button disabled onClick={action}>
        Saving
      </Button>,
    );
    await user.click(screen.getByRole("button", { name: "Saving" }));
    expect(action).not.toHaveBeenCalled();
  });

  it("ignores rapid repeat clicks once disabled", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    const { rerender } = render(<Button onClick={action}>Pay</Button>);
    await user.click(screen.getByRole("button", { name: "Pay" }));
    rerender(
      <Button disabled onClick={action}>
        Pay
      </Button>,
    );
    await user.click(screen.getByRole("button", { name: "Pay" }));
    await user.click(screen.getByRole("button", { name: "Pay" }));
    expect(action).toHaveBeenCalledTimes(1);
  });
});
